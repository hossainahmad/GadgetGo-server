import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { toNodeHandler } from "better-auth/node";
import { auth } from "./config/auth";
import { env } from "./config/env";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler";
import { requestLogger } from "./middleware/requestLogger";
import { analyticsRouter } from "./modules/analytics.routes";
import { bookingRouter } from "./modules/booking.routes";
import { equipmentRouter } from "./modules/equipment.routes";
import { favoriteRouter } from "./modules/favorite.routes";
import { paymentRouter } from "./modules/payment.routes";
import { reviewRouter } from "./modules/review.routes";
import { sessionRouter } from "./modules/session.routes";
import { uploadRouter } from "./modules/upload.routes";
import { userRouter } from "./modules/user.routes";

export const app = express();

// Render/Vercel sit behind a proxy; without this, rate limits and secure
// cookies see the wrong scheme.
app.set("trust proxy", 1);
app.use(requestLogger);

app.use(
  cors({
    origin: [env.CLIENT_URL],
    credentials: true,
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
  }),
);

app.use(cookieParser());

/**
 * Order matters. Stripe signs the raw request body, so it must be captured
 * before any JSON parser runs. BetterAuth likewise reads the raw stream.
 */
app.use("/api/payments/webhook", express.raw({ type: "application/json" }));
app.all("/api/auth/*splat", toNodeHandler(auth));
app.use(express.json({ limit: "12mb" }));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, uptime: process.uptime(), env: env.NODE_ENV });
});

app.use("/api/session", sessionRouter);
app.use("/api/equipment", equipmentRouter);
app.use("/api/favorites", favoriteRouter);
app.use("/api/bookings", bookingRouter);
app.use("/api/payments", paymentRouter);
app.use("/api/users", userRouter);
app.use("/api/analytics", analyticsRouter);
app.use("/api/uploads", uploadRouter);
app.use("/api/reviews", reviewRouter);

app.use(notFoundHandler);
app.use(errorHandler);
