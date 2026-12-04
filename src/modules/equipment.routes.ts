import { Router } from "express";
import { z } from "zod";
import { optionalAuth } from "../middleware/optionalAuth.js";
import { verifyAdmin, verifyToken } from "../middleware/verifyToken.js";
import { Equipment } from "../models/equipment.model.js";
import { userFilter, usersCollection } from "../models/user.model.js";
import { ApiError } from "../utils/ApiError.js";
import { parseDate, reservedQuantity } from "../utils/availability.js";
import { loadUsersByIds, serializeEquipment } from "../utils/serialize.js";
import { uniqueSlug } from "../utils/slug.js";
import { CATEGORIES, RENTAL_TYPES } from "../constants.js";

export const equipmentRouter = Router();

const listQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  category: z.enum(CATEGORIES).optional(),
  rentalType: z.enum(RENTAL_TYPES).optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  available: z.enum(["true", "false"]).optional(),
  sort: z.enum(["newest", "price_asc", "price_desc"]).default("newest"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(60).default(12),
});

const createSchema = z.object({
  name: z.string().trim().min(3, "Name must be at least 3 characters").max(120),
  description: z.string().trim().min(20, "Describe the equipment in at least 20 characters"),
  category: z.enum(CATEGORIES),
  location: z.string().trim().min(2, "Location is required").max(120),
  price: z.coerce.number().min(1, "Price must be greater than zero"),
  rentalType: z.enum(RENTAL_TYPES),
  quantity: z.coerce.number().int().min(1, "Quantity must be at least 1"),
  condition: z.string().trim().max(60).default("good"),
  brand: z.string().trim().max(80).optional().default(""),
  model: z.string().trim().max(80).optional().default(""),
  images: z.array(z.string().url()).min(1, "At least one image is required").max(6),
  terms: z.string().trim().max(2000).optional().default(""),
});

const updateSchema = createSchema.partial();

const statusSchema = z.object({
  status: z.enum(["approved", "rejected"]),
  rejectionReason: z.string().trim().max(300).optional(),
});

/**
 * Public listing with server-side search, filtering, sorting and pagination.
 * Challenge 1 lives here — nothing is filtered on the client.
 */
equipmentRouter.get("/", async (req, res) => {
  const query = listQuerySchema.parse(req.query);

  const filter: Record<string, unknown> = { status: "approved" };

  if (query.search) {
    const term = new RegExp(query.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ name: term }, { location: term }, { brand: term }];
  }
  if (query.category) filter.category = query.category;
  if (query.rentalType) filter.rentalType = query.rentalType;
  if (query.available === "true") filter.quantity = { $gt: 0 };
  if (query.available === "false") filter.quantity = { $lte: 0 };

  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    filter.price = {
      ...(query.minPrice !== undefined ? { $gte: query.minPrice } : {}),
      ...(query.maxPrice !== undefined ? { $lte: query.maxPrice } : {}),
    };
  }

  const sortMap = {
    newest: { createdAt: -1 },
    price_asc: { price: 1 },
    price_desc: { price: -1 },
  } as const;

  const skip = (query.page - 1) * query.limit;

  const [docs, total] = await Promise.all([
    Equipment.find(filter)
      .sort(sortMap[query.sort])
      .skip(skip)
      .limit(query.limit)
      .lean(),
    Equipment.countDocuments(filter),
  ]);

  const owners = await loadUsersByIds(docs.map((doc) => doc.ownerId));

  res.json({
    items: docs.map((doc) => serializeEquipment(doc, owners.get(doc.ownerId))),
    page: query.page,
    limit: query.limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / query.limit)),
  });
});

/** Home page: the six newest approved listings. */
equipmentRouter.get("/featured", async (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 6) || 6, 12);
  const docs = await Equipment.find({ status: "approved" })
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();

  const owners = await loadUsersByIds(docs.map((doc) => doc.ownerId));
  res.json({
    items: docs.map((doc) => serializeEquipment(doc, owners.get(doc.ownerId))),
  });
});

/** Owner dashboard: everything this owner listed, any status. */
equipmentRouter.get("/mine", verifyToken, async (req, res) => {
  const docs = await Equipment.find({ ownerId: req.user!.id })
    .sort({ createdAt: -1 })
    .lean();
  const owner = await usersCollection().findOne(userFilter(req.user!.id));
  res.json({
    items: docs.map((doc) => serializeEquipment(doc, owner)),
  });
});

/** Admin dashboard: every listing regardless of review status. */
equipmentRouter.get("/admin/all", verifyToken, verifyAdmin, async (_req, res) => {
  const docs = await Equipment.find().sort({ createdAt: -1 }).limit(500).lean();
  const owners = await loadUsersByIds(docs.map((doc) => doc.ownerId));
  res.json({
    items: docs.map((doc) => serializeEquipment(doc, owners.get(doc.ownerId))),
  });
});

/**
 * Single item. Pending/rejected listings are visible only to their owner and
 * to admins, so a preview link works without leaking unapproved inventory.
 */
equipmentRouter.get("/:id", optionalAuth, async (req, res) => {
  const doc = await Equipment.findById(req.params.id).lean();
  if (!doc) throw ApiError.notFound("Equipment not found");

  const isPrivileged =
    req.user &&
    (req.user.role === "admin" || req.user.id === doc.ownerId);

  if (doc.status !== "approved" && !isPrivileged) {
    throw ApiError.notFound("Equipment not found");
  }

  const owner = await usersCollection().findOne(userFilter(doc.ownerId));

  // Live availability for the default next-30-day window is computed on demand
  // by the booking quote endpoint; here we expose the total stock only.
  res.json({ item: serializeEquipment(doc, owner) });
});

equipmentRouter.post("/", verifyToken, async (req, res) => {
  if (req.user!.role !== "owner" && req.user!.role !== "admin") {
    throw ApiError.forbidden(
      "Only owners can list equipment. Ask an admin to upgrade your account.",
    );
  }

  const payload = createSchema.parse(req.body);

  const equipment = await Equipment.create({
    ...payload,
    ownerId: req.user!.id,
    slug: uniqueSlug(payload.name),
    status: "pending",
  });

  const owner = await usersCollection().findOne(userFilter(req.user!.id));
  res.status(201).json({ item: serializeEquipment(equipment.toObject(), owner) });
});

equipmentRouter.patch("/:id", verifyToken, async (req, res) => {
  const payload = updateSchema.parse(req.body);
  const equipment = await Equipment.findById(req.params.id);
  if (!equipment) throw ApiError.notFound("Equipment not found");

  const isOwner = equipment.ownerId === req.user!.id;
  if (!isOwner && req.user!.role !== "admin") {
    throw ApiError.forbidden("You can only edit your own listings");
  }

  Object.assign(equipment, payload);

  // Any edit by an owner sends the listing back for review.
  if (isOwner && req.user!.role !== "admin") {
    equipment.status = "pending";
    equipment.rejectionReason = "";
  }

  await equipment.save();
  const owner = await usersCollection().findOne(userFilter(equipment.ownerId));
  res.json({ item: serializeEquipment(equipment.toObject(), owner) });
});

equipmentRouter.delete("/:id", verifyToken, async (req, res) => {
  const equipment = await Equipment.findById(req.params.id);
  if (!equipment) throw ApiError.notFound("Equipment not found");

  const isOwner = equipment.ownerId === req.user!.id;
  if (!isOwner && req.user!.role !== "admin") {
    throw ApiError.forbidden("You can only delete your own listings");
  }

  await equipment.deleteOne();
  res.json({ ok: true });
});

/** Admin approval gate. */
equipmentRouter.patch("/:id/status", verifyToken, verifyAdmin, async (req, res) => {
  const { status, rejectionReason } = statusSchema.parse(req.body);

  if (status === "rejected" && !rejectionReason) {
    throw ApiError.badRequest("A reason is required when rejecting a listing");
  }

  const equipment = await Equipment.findByIdAndUpdate(
    req.params.id,
    {
      status,
      rejectionReason: status === "rejected" ? rejectionReason : "",
    },
    { new: true },
  );

  if (!equipment) throw ApiError.notFound("Equipment not found");
  const owner = await usersCollection().findOne(userFilter(equipment.ownerId));
  res.json({ item: serializeEquipment(equipment.toObject(), owner) });
});

/** Availability preview used by the details page before the modal opens. */
equipmentRouter.get("/:id/availability", async (req, res) => {
  const { start, end } = z
    .object({ start: z.string(), end: z.string() })
    .parse(req.query);

  const equipment = await Equipment.findById(req.params.id).lean();
  if (!equipment) throw ApiError.notFound("Equipment not found");

  const startDate = parseDate(start, "start");
  const endDate = parseDate(end, "end");
  const reserved = await reservedQuantity(equipment._id, startDate, endDate);

  res.json({
    total: equipment.quantity,
    reserved,
    available: Math.max(0, equipment.quantity - reserved),
  });
});


