import { Schema, model, type Types } from "mongoose";

const reviewSchema = new Schema(
  {
    userId: { type: String, required: true, index: true },
    name: { type: String, required: true },
    role: { type: String, default: "" },
    equipmentId: {
      type: Schema.Types.ObjectId,
      ref: "Equipment",
      default: null,
    },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, required: true, trim: true },
    featured: { type: Boolean, default: false, index: true },
  },
  { timestamps: true },
);

export interface ReviewShape {
  _id: Types.ObjectId;
  userId: string;
  name: string;
  role: string;
  equipmentId: Types.ObjectId | null;
  rating: number;
  comment: string;
  featured: boolean;
  createdAt: Date;
}

export const Review = model("Review", reviewSchema);
