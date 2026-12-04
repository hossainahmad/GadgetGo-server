import { Router } from "express";
import { isValidObjectId } from "mongoose";
import { z } from "zod";
import { getStripe } from "../config/stripe.js";
import { env } from "../config/env.js";
import { CURRENCY } from "../constants.js";
import { verifyAdmin, verifyOwner, verifyRenter, verifyToken } from "../middleware/verifyToken.js";
import { Booking } from "../models/booking.model.js";
import { Equipment } from "../models/equipment.model.js";
import { Payment } from "../models/payment.model.js";
import { userFilter, usersCollection } from "../models/user.model.js";
import { ApiError } from "../utils/ApiError.js";
import { assertAvailability, parseDate, reservedQuantity } from "../utils/availability.js";
import { calculateQuote } from "../utils/pricing.js";
import { loadUsersByIds, serializeBooking } from "../utils/serialize.js";

export const bookingRouter = Router();

const quoteSchema = z.object({
  equipmentId: z.string().min(1),
  startDate: z.string(),
  endDate: z.string(),
  quantity: z.coerce.number().int().min(1).default(1),
});

const checkoutSchema = quoteSchema.extend({
  contactNumber: z.string().trim().min(6, "A contact number is required").max(30),
  deliveryAddress: z.string().trim().min(5, "A delivery address is required").max(300),
  notes: z.string().trim().max(500).optional().default(""),
});

const statusSchema = z.object({
  bookingStatus: z.enum(["confirmed", "active", "completed", "cancelled"]),
});

async function loadBookableEquipment(equipmentId: string) {
  const equipment = await Equipment.findById(equipmentId);
  if (!equipment) throw ApiError.notFound("Equipment not found");
  if (equipment.status !== "approved") {
    throw ApiError.badRequest("This equipment is not available for booking yet");
  }
  return equipment;
}

/** Price + availability preview. The client never computes the total itself. */
bookingRouter.post("/quote", verifyToken, verifyRenter, async (req, res) => {
  const body = quoteSchema.parse(req.body);
  const equipment = await loadBookableEquipment(body.equipmentId);

  const startDate = parseDate(body.startDate, "startDate");
  const endDate = parseDate(body.endDate, "endDate");

  await assertAvailability(
    String(equipment._id),
    equipment.quantity,
    body.quantity,
    startDate,
    endDate,
  );

  const quote = calculateQuote({
    unitPrice: equipment.price,
    rentalType: equipment.rentalType,
    startDate,
    endDate,
    quantity: body.quantity,
  });

  const reserved = await reservedQuantity(equipment._id, startDate, endDate);

  res.json({
    ...quote,
    available: Math.max(0, equipment.quantity - reserved),
  });
});

/**
 * Creates the booking, then hands off to Stripe Checkout. The booking exists
 * before payment so the webhook has something to reconcile against.
 */
bookingRouter.post("/checkout", verifyToken, verifyRenter, async (req, res) => {
  const body = checkoutSchema.parse(req.body);
  const equipment = await loadBookableEquipment(body.equipmentId);

  if (equipment.ownerId === req.user!.id) {
    throw ApiError.badRequest("You cannot rent your own equipment");
  }

  const startDate = parseDate(body.startDate, "startDate");
  const endDate = parseDate(body.endDate, "endDate");

  await assertAvailability(
    String(equipment._id),
    equipment.quantity,
    body.quantity,
    startDate,
    endDate,
  );

  const quote = calculateQuote({
    unitPrice: equipment.price,
    rentalType: equipment.rentalType,
    startDate,
    endDate,
    quantity: body.quantity,
  });

  // Fail before writing anything if Stripe is not configured, otherwise an
  // unpayable booking would be left behind.
  const stripe = getStripe();

  const booking = await Booking.create({
    customerId: req.user!.id,
    ownerId: equipment.ownerId,
    equipmentId: equipment._id,
    equipmentName: equipment.name,
    equipmentImage: equipment.images[0] ?? "",
    startDate,
    endDate,
    quantity: body.quantity,
    contactNumber: body.contactNumber,
    deliveryAddress: body.deliveryAddress,
    notes: body.notes,
    unitPrice: quote.unitPrice,
    rentalType: quote.rentalType,
    durationUnits: quote.durationUnits,
    subtotal: quote.subtotal,
    serviceFee: quote.serviceFee,
    total: quote.total,
    paymentStatus: "unpaid",
    bookingStatus: "pending",
  });

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    customer_email: req.user!.email,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: CURRENCY,
          unit_amount: Math.round(quote.total * 100),
          product_data: {
            name: equipment.name,
            description: `${quote.quantity} × ${quote.durationUnits} ${equipment.rentalType} rental`,
          },
        },
      },
    ],
    metadata: {
      bookingId: String(booking._id),
      customerId: req.user!.id,
      ownerId: equipment.ownerId,
    },
    success_url: `${env.CLIENT_URL}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${env.CLIENT_URL}/equipment/${String(equipment._id)}?payment=cancelled`,
  });

  res.status(201).json({
    bookingId: String(booking._id),
    url: session.url,
    total: quote.total,
  });
});

bookingRouter.get("/mine", verifyToken, async (req, res) => {
  const docs = await Booking.find({ customerId: req.user!.id })
    .sort({ createdAt: -1 })
    .lean();
  const owners = await loadUsersByIds(docs.map((doc) => doc.ownerId));
  res.json({
    items: docs.map((doc) => serializeBooking(doc, null, owners.get(doc.ownerId))),
  });
});

bookingRouter.get("/owner", verifyToken, verifyOwner, async (req, res) => {
  const docs = await Booking.find({ ownerId: req.user!.id })
    .sort({ createdAt: -1 })
    .lean();
  const customers = await loadUsersByIds(docs.map((doc) => doc.customerId));
  const owner = await usersCollection().findOne(userFilter(req.user!.id));
  res.json({
    items: docs.map((doc) =>
      serializeBooking(doc, customers.get(doc.customerId), owner),
    ),
  });
});

bookingRouter.get("/", verifyToken, verifyAdmin, async (_req, res) => {
  const docs = await Booking.find().sort({ createdAt: -1 }).limit(500).lean();
  const users = await loadUsersByIds(
    docs.flatMap((doc) => [doc.customerId, doc.ownerId]),
  );
  res.json({
    items: docs.map((doc) =>
      serializeBooking(doc, users.get(doc.customerId), users.get(doc.ownerId)),
    ),
  });
});

/**
 * Single booking, used by the printable invoice. Visible to the customer who
 * booked it, the equipment owner, and admins.
 */
bookingRouter.get("/:id", verifyToken, async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw ApiError.notFound("Booking not found");

  const booking = await Booking.findById(id);
  if (!booking) throw ApiError.notFound("Booking not found");

  const isCustomer = booking.customerId === req.user!.id;
  const isOwner = booking.ownerId === req.user!.id;
  if (!isCustomer && !isOwner && req.user!.role !== "admin") {
    throw ApiError.forbidden();
  }

  const users = await loadUsersByIds([booking.customerId, booking.ownerId]);
  const customer = users.get(booking.customerId);
  const payment = await Payment.findOne({ bookingId: booking._id }).lean();

  res.json({
    item: serializeBooking(
      booking.toObject(),
      customer,
      users.get(booking.ownerId),
    ),
    customer: customer
      ? {
          name: customer.name,
          email: customer.email,
          phone: customer.phone ?? null,
          address: customer.address ?? null,
        }
      : null,
    payment: payment
      ? {
          id: String(payment._id),
          amount: payment.amount,
          currency: payment.currency,
          status: payment.status,
          reference: payment.stripePaymentIntentId || payment.stripeSessionId,
          paidAt: payment.status === "paid" ? payment.createdAt : null,
        }
      : null,
  });
});

/** Owners manage their own bookings; admins can manage any. */
bookingRouter.patch("/:id/status", verifyToken, async (req, res) => {
  const { bookingStatus } = statusSchema.parse(req.body);

  const booking = await Booking.findById(req.params.id);
  if (!booking) throw ApiError.notFound("Booking not found");

  const isOwner = booking.ownerId === req.user!.id;
  if (!isOwner && req.user!.role !== "admin") {
    throw ApiError.forbidden("You can only manage bookings for your own equipment");
  }

  if (bookingStatus === "completed" && booking.paymentStatus !== "paid") {
    throw ApiError.badRequest("An unpaid booking cannot be marked as completed");
  }

  booking.bookingStatus = bookingStatus;
  await booking.save();

  const users = await loadUsersByIds([booking.customerId, booking.ownerId]);
  res.json({
    item: serializeBooking(
      booking.toObject(),
      users.get(booking.customerId),
      users.get(booking.ownerId),
    ),
  });
});
