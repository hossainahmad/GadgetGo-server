import type {} from "./types/express.js";
import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import cookieParser from "cookie-parser";
import { toNodeHandler } from "better-auth/node";
import { auth } from "./config/auth.js";
import { connectDatabase } from "./config/db.js";
import { env } from "./config/env.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { requestLogger } from "./middleware/requestLogger.js";
import { analyticsRouter } from "./modules/analytics.routes.js";
import { bookingRouter } from "./modules/booking.routes.js";
import { equipmentRouter } from "./modules/equipment.routes.js";
import { favoriteRouter } from "./modules/favorite.routes.js";
import { paymentRouter } from "./modules/payment.routes.js";
import { reviewRouter } from "./modules/review.routes.js";
import { sessionRouter } from "./modules/session.routes.js";
import { uploadRouter } from "./modules/upload.routes.js";
import { userRouter } from "./modules/user.routes.js";

export const app = express();

// Render/Vercel sit behind a proxy; without this, rate limits and secure
// cookies see the wrong scheme.
app.set("trust proxy", 1);
app.disable("x-powered-by");
app.use(requestLogger);
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()",
  );
  next();
});

app.use(
  cors({
    origin: [env.CLIENT_URL],
    credentials: true,
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
  }),
);

app.use(cookieParser());
app.use(async (_req, _res, next) => {
  await connectDatabase();
  next();
});

/**
 * Order matters. Stripe signs the raw request body, so it must be captured
 * before any JSON parser runs. BetterAuth likewise reads the raw stream.
 */
app.use("/api/payments/webhook", express.raw({ type: "application/json" }));
app.all("/api/auth/*splat", toNodeHandler(auth));
app.use(express.json({ limit: "12mb" }));

app.get("/api/health", (_req, res) => {
  const dbReady = mongoose.connection.readyState === 1;
  res.status(dbReady ? 200 : 503).json({
    ok: dbReady,
    db:
      ["disconnected", "connected", "connecting", "disconnecting"][
        mongoose.connection.readyState
      ] ?? "unknown",
    uptime: process.uptime(),
    env: env.NODE_ENV,
  });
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
export default app;
