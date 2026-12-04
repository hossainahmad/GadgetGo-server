import { Router } from "express";
import { z } from "zod";
import { ROLES } from "../constants.js";
import { verifyAdmin, verifyToken } from "../middleware/verifyToken.js";
import { Booking } from "../models/booking.model.js";
import { Equipment } from "../models/equipment.model.js";
import { Favorite } from "../models/favorite.model.js";
import { userFilter, usersCollection } from "../models/user.model.js";
import { ApiError } from "../utils/ApiError.js";
import { serializeUser } from "../utils/serialize.js";

export const userRouter = Router();

const updateProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters")
    .max(80)
    .optional(),
  phone: z.string().trim().max(30).optional(),
  address: z.string().trim().max(300).optional(),
  image: z.string().url("Photo must be a valid image URL").optional(),
});

const roleSchema = z.object({ role: z.enum(ROLES) });

userRouter.get("/me", verifyToken, async (req, res) => {
  const user = await usersCollection().findOne(userFilter(req.user!.id));
  if (!user) throw ApiError.unauthorized("Account no longer exists");
  res.json({ user: serializeUser(user) });
});

userRouter.patch("/me", verifyToken, async (req, res) => {
  const payload = updateProfileSchema.parse(req.body);

  if (Object.keys(payload).length === 0) {
    throw ApiError.badRequest("Nothing to update");
  }

  const updated = await usersCollection().findOneAndUpdate(
    userFilter(req.user!.id),
    { $set: { ...payload, updatedAt: new Date() } },
    { returnDocument: "after" },
  );

  if (!updated) throw ApiError.notFound("Account not found");
  res.json({ user: serializeUser(updated) });
});

/** Admin — every registered user, newest firsst. */
userRouter.get("/", verifyToken, verifyAdmin, async (_req, res) => {
  const users = await usersCollection()
    .find({})
    .sort({ createdAt: -1 })
    .limit(500)
    .toArray();

  res.json({ items: users.map(serializeUser) });
});

/** Admin — promote or demote. The role is re-issued on the user's next login. */
userRouter.patch("/:id/role", verifyToken, verifyAdmin, async (req, res) => {
  const { role } = roleSchema.parse(req.body);
  const id = String(req.params.id);

  if (id === req.user!.id) {
    throw ApiError.badRequest("You cannot change your own role");
  }

  const updated = await usersCollection().findOneAndUpdate(
    userFilter(id),
    { $set: { role, updatedAt: new Date() } },
    { returnDocument: "after" },
  );

  if (!updated) throw ApiError.notFound("User not found");
  res.json({ user: serializeUser(updated) });
});

/** Admin — remove an account and the records that belong to it. */
userRouter.delete("/:id", verifyToken, verifyAdmin, async (req, res) => {
  const id = String(req.params.id);

  if (id === req.user!.id) {
    throw ApiError.badRequest("You cannot delete your own account");
  }

  const user = await usersCollection().findOne(userFilter(id));
  if (!user) throw ApiError.notFound("User not found");

  await Promise.all([
    Equipment.deleteMany({ ownerId: id }),
    Favorite.deleteMany({ userId: id }),
    Booking.updateMany(
      { customerId: id, bookingStatus: { $in: ["pending", "confirmed"] } },
      { $set: { bookingStatus: "cancelled" } },
    ),
    usersCollection().deleteOne(userFilter(id)),
  ]);

  res.json({ ok: true });
});
