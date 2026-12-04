import { Schema, model, type Types } from "mongoose";
import { PAYMENT_STATUSES, type PaymentStatus } from "../constants.js";

const paymentSchema = new Schema(
  {
    bookingId: {
      type: Schema.Types.ObjectId,
      ref: "Booking",
      required: true,
      index: true,
    },
    customerId: { type: String, required: true, index: true },
    ownerId: { type: String, required: true, index: true },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, required: true, default: "usd" },
    stripeSessionId: { type: String, required: true },
    stripePaymentIntentId: { type: String, default: "" },
    status: { type: String, enum: PAYMENT_STATUSES, default: "unpaid" },
    receiptUrl: { type: String, default: "" },
  },
  { timestamps: true },
);

/**
 * Unique so a retried webhook (Stripe retries for up to three days) can never
 * double-charge or double-record a payment.
 */
paymentSchema.index({ stripeSessionId: 1 }, { unique: true });

export interface PaymentShape {
  _id: Types.ObjectId;
  bookingId: Types.ObjectId;
  customerId: string;
  ownerId: string;
  amount: number;
  currency: string;
  stripeSessionId: string;
  stripePaymentIntentId: string;
  status: PaymentStatus;
  receiptUrl: string;
  createdAt: Date;
}

export const Payment = model("Payment", paymentSchema);
