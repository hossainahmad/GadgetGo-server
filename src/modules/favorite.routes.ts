import { Router } from "express";
import { verifyCustomer, verifyToken } from "../middleware/verifyToken.js";
import { Equipment } from "../models/equipment.model.js";
import { Favorite } from "../models/favorite.model.js";
import { ApiError } from "../utils/ApiError.js";
import { serializeEquipment } from "../utils/serialize.js";

export const favoriteRouter = Router();

favoriteRouter.use(verifyToken, verifyCustomer);

favoriteRouter.get("/", async (req, res) => {
  const favorites = await Favorite.find({ userId: req.user!.id })
    .sort({ createdAt: -1 })
    .lean();

  const equipment = await Equipment.find({
    _id: { $in: favorites.map((favorite) => favorite.equipmentId) },
  }).lean();

  const byId = new Map(equipment.map((item) => [String(item._id), item]));

  res.json({
    items: favorites
      .map((favorite) => {
        const item = byId.get(String(favorite.equipmentId));
        if (!item) return null;
        return {
          id: String(favorite._id),
          equipment: serializeEquipment(item),
          createdAt: favorite.createdAt,
        };
      })
      .filter(Boolean),
  });
});

favoriteRouter.post("/:equipmentId", async (req, res) => {
  const equipment = await Equipment.findById(req.params.equipmentId).lean();
  if (!equipment) throw ApiError.notFound("Equipment not found");

  const existing = await Favorite.findOne({
    userId: req.user!.id,
    equipmentId: equipment._id,
  });

  if (existing) {
    return res.json({ ok: true, alreadySaved: true });
  }

  await Favorite.create({
    userId: req.user!.id,
    equipmentId: equipment._id,
  });

  res.status(201).json({ ok: true, alreadySaved: false });
});

favoriteRouter.delete("/:equipmentId", async (req, res) => {
  await Favorite.deleteOne({
    userId: req.user!.id,
    equipmentId: req.params.equipmentId,
  });
  res.json({ ok: true });
});
