import { Schema, model, type Types } from "mongoose";
import { CATEGORIES, EQUIPMENT_STATUSES, RENTAL_TYPES } from "../constants.js";

const equipmentSchema = new Schema(
  {
    ownerId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true },
    description: { type: String, required: true, trim: true },
    category: { type: String, enum: CATEGORIES, required: true },
    location: { type: String, required: true, trim: true },
    price: { type: Number, required: true, min: 0 },
    rentalType: { type: String, enum: RENTAL_TYPES, required: true },
    quantity: { type: Number, required: true, min: 1 },
    condition: { type: String, default: "good", trim: true },
    brand: { type: String, default: "", trim: true },
    model: { type: String, default: "", trim: true },
    images: { type: [String], default: [] },
    terms: { type: String, default: "" },
    status: {
      type: String,
      enum: EQUIPMENT_STATUSES,
      default: "pending",
      index: true,
    },
    rejectionReason: { type: String, default: "" },
    ratingAvg: { type: Number, default: 0, min: 0, max: 5 },
    reviewCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
);

equipmentSchema.index({ status: 1, category: 1, price: 1, createdAt: -1 });
equipmentSchema.index({ name: "text", location: "text" });

export type EquipmentDoc = {
  _id: Types.ObjectId;
  ownerId: string;
  name: string;
  slug: string;
  description: string;
  category: (typeof CATEGORIES)[number];
  location: string;
  price: number;
  rentalType: (typeof RENTAL_TYPES)[number];
  quantity: number;
  condition: string;
  brand: string;
  model: string;
  images: string[];
  terms: string;
  status: (typeof EQUIPMENT_STATUSES)[number];
  rejectionReason: string;
  ratingAvg: number;
  reviewCount: number;
  createdAt: Date;
  updatedAt: Date;
};

export const Equipment = model("Equipment", equipmentSchema);
