import { Schema, model, type Types } from "mongoose";
import {
  BOOKING_STATUSES,
  PAYMENT_STATUSES,
  RENTAL_TYPES,
  type BookingStatus,
  type PaymentStatus,
  type RentalType,
} from "../constants.js";

const bookingSchema = new Schema(
  {
    customerId: { type: String, required: true, index: true },
    ownerId: { type: String, required: true, index: true },
    equipmentId: {
      type: Schema.Types.ObjectId,
      ref: "Equipment",
      required: true,
      index: true,
    },
    // Snapshot so history stays readable if the listing is edited or deleted.
    equipmentName: { type: String, required: true },
    equipmentImage: { type: String, default: "" },

    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    quantity: { type: Number, required: true, min: 1 },
    contactNumber: { type: String, required: true },
    deliveryAddress: { type: String, required: true },
    notes: { type: String, default: "" },

    unitPrice: { type: Number, required: true, min: 0 },
    rentalType: { type: String, enum: RENTAL_TYPES, required: true },
    durationUnits: { type: Number, required: true, min: 1 },
    subtotal: { type: Number, required: true, min: 0 },
    serviceFee: { type: Number, required: true, min: 0 },
    total: { type: Number, required: true, min: 0 },

    paymentStatus: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: "unpaid",
      index: true,
    },
    bookingStatus: {
      type: String,
      enum: BOOKING_STATUSES,
      default: "pending",
      index: true,
    },
  },
  { timestamps: true },
);

// Drives the overlap query in utils/availability.ts
bookingSchema.index({ equipmentId: 1, startDate: 1, endDate: 1 });

export interface BookingShape {
  _id: Types.ObjectId;
  customerId: string;
  ownerId: string;
  equipmentId: Types.ObjectId;
  equipmentName: string;
  equipmentImage: string;
  startDate: Date;
  endDate: Date;
  quantity: number;
  contactNumber: string;
  deliveryAddress: string;
  notes: string;
  unitPrice: number;
  rentalType: RentalType;
  durationUnits: number;
  subtotal: number;
  serviceFee: number;
  total: number;
  paymentStatus: PaymentStatus;
  bookingStatus: BookingStatus;
  createdAt: Date;
  updatedAt: Date;
}

export const Booking = model("Booking", bookingSchema);
