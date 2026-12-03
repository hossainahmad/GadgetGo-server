import { Schema, model, type Types } from "mongoose";

const favoriteSchema = new Schema(
  {
    userId: { type: String, required: true, index: true },
    equipmentId: {
      type: Schema.Types.ObjectId,
      ref: "Equipment",
      required: true,
      index: true,
    },
  },
  { timestamps: true },
);

favoriteSchema.index({ userId: 1, equipmentId: 1 }, { unique: true });

export interface FavoriteShape {
  _id: Types.ObjectId;
  userId: string;
  equipmentId: Types.ObjectId;
  createdAt: Date;
}

export const Favorite = model("Favorite", favoriteSchema);
