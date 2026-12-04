import { Router } from "express";
import type Stripe from "stripe";
import { getStripe } from "../config/stripe.js";
import { env } from "../config/env.js";
import { verifyToken } from "../middleware/verifyToken.js";
import { Booking } from "../models/booking.model.js";
import { Payment } from "../models/payment.model.js";
import { ApiError } from "../utils/ApiError.js";
import { serializeBooking } from "../utils/serialize.js";
import { loadUsersByIds } from "../utils/serialize.js";

export const paymentRouter = Router();

/**
 * Reconciles a completed Checkout Session. Safe to call repeatedly: the
 * payment row is upserted on `stripeSessionId`, so both the webhook and the
 * success-page fallback can run without double-counting.
 */
async function settleSession(session: Stripe.Checkout.Session) {
  const bookingId = session.metadata?.bookingId;
  if (!bookingId) return null;

  const booking = await Booking.findById(bookingId);
  if (!booking) return null;

  const paid = session.payment_status === "paid";

  await Payment.findOneAndUpdate(
    { stripeSessionId: session.id },
    {
      bookingId: booking._id,
      customerId: booking.customerId,
      ownerId: booking.ownerId,
      amount: (session.amount_total ?? 0) / 100,
      currency: session.currency ?? "usd",
      stripePaymentIntentId:
        typeof session.payment_intent === "string"
          ? session.payment_intent
          : (session.payment_intent?.id ?? ""),
      status: paid ? "paid" : "unpaid",
      receiptUrl: session.url ?? "",
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );

  if (paid && booking.paymentStatus !== "paid") {
    booking.paymentStatus = "paid";
    booking.bookingStatus = "confirmed";
    await booking.save();
  }

  return booking;
}

/**
 * Stripe webhook. `req.body` is a raw Buffer here — the route is mounted with
 * express.raw() before express.json() in app.ts. Getting that order wrong makes
 * every signature check fail.
 */
paymentRouter.post("/webhook", async (req, res) => {
  if (!env.STRIPE_WEBHOOK_SECRET) {
    return res.status(503).json({ message: "Webhook secret is not configured" });
  }

  const signature = req.headers["stripe-signature"];
  if (typeof signature !== "string") {
    return res.status(400).json({ message: "Missing Stripe signature" });
  }

  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(
      req.body as Buffer,
      signature,
      env.STRIPE_WEBHOOK_SECRET,
    );
  } catch (error) {
    console.error("[stripe] signature verification failed", error);
    return res.status(400).json({ message: "Invalid Stripe signature" });
  }

  switch (event.type) {
    case "checkout.session.completed":
      await settleSession(event.data.object);
      break;
    case "checkout.session.async_payment_failed":
      await settleSession(event.data.object);
      break;
    default:
      break;
  }

  // Always 2xx so Stripe stops retrying events we intentionally ignore.
  res.json({ received: true });
});

/**
 * Success-page fallback. In local development the browser usually arrives
 * before the webhook has fired, so the page would otherwise show "unpaid".
 */
paymentRouter.get("/verify", verifyToken, async (req, res) => {
  const sessionId = req.query.session_id;
  if (typeof sessionId !== "string" || !sessionId) {
    throw ApiError.badRequest("session_id is required");
  }

  const session = await getStripe().checkout.sessions.retrieve(sessionId);
  const booking = await settleSession(session);

  if (!booking) throw ApiError.notFound("Booking not found for this session");
  if (booking.customerId !== req.user!.id && req.user!.role !== "admin") {
    throw ApiError.forbidden();
  }

  const users = await loadUsersByIds([booking.customerId, booking.ownerId]);
  res.json({
    item: serializeBooking(
      booking.toObject(),
      users.get(booking.customerId),
      users.get(booking.ownerId),
    ),
  });
});

paymentRouter.get("/mine", verifyToken, async (req, res) => {
  const items = await Payment.find({ customerId: req.user!.id })
    .sort({ createdAt: -1 })
    .lean();
  res.json({ items });
});
