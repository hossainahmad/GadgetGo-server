import { Router } from "express";
import { z } from "zod";
import { verifyToken } from "../middleware/verifyToken.js";
import { Review } from "../models/review.model.js";
import { ApiError } from "../utils/ApiError.js";
import { serializeReview } from "../utils/serialize.js";

export const reviewRouter = Router();

/** Public — powers the home page testimonial grid. */
reviewRouter.get("/featured", async (_req, res) => {
  const docs = await Review.find({ featured: true })
    .sort({ createdAt: -1 })
    .limit(6)
    .lean();
  res.json({ items: docs.map(serializeReview) });
});

const createSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().min(10, "Say a little more than that").max(600),
  role: z.string().trim().max(60).optional().default(""),
});

reviewRouter.post("/", verifyToken, async (req, res) => {
  const payload = createSchema.parse(req.body);

  const existing = await Review.findOne({ userId: req.user!.id });
  if (existing) {
    throw ApiError.conflict("You have already submitted a review");
  }

  const review = await Review.create({
    userId: req.user!.id,
    name: req.user!.name,
    role: payload.role,
    rating: payload.rating,
    comment: payload.comment,
    featured: false,
  });

  res.status(201).json({ item: serializeReview(review.toObject()) });
});
