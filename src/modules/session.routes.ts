import { Router } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../config/auth.js";
import { verifyToken } from "../middleware/verifyToken.js";
import { userFilter, usersCollection } from "../models/user.model.js";
import { ApiError } from "../utils/ApiError.js";
import { AUTH_COOKIE, cookieOptions, signToken } from "../utils/jwt.js";
import { serializeUser } from "../utils/serialize.js";

export const sessionRouter = Router();

/**
 * Exchanges a BetterAuth session (email/password or Google) for the JWT that
 * the rest of the API uses. Called by the client immediately after any
 * successful sign-in.
 */
sessionRouter.post("/token", async (req, res) => {
  const session = await auth.api.getSession({
    headers: fromNodeHeaders(req.headers),
  });

  if (!session?.user?.id) {
    throw ApiError.unauthorized("No active session — please sign in again");
  }

  const user = await usersCollection().findOne(userFilter(session.user.id));
  if (!user) {
    throw ApiError.unauthorized("Account no longer exists");
  }

  const token = signToken(user);
  res.cookie(AUTH_COOKIE, token, cookieOptions);
  res.json({ user: serializeUser(user) });
});

sessionRouter.get("/me", verifyToken, async (req, res) => {
  const user = await usersCollection().findOne(userFilter(req.user!.id));
  if (!user) {
    throw ApiError.unauthorized("Account no longer exists");
  }
  res.json({ user: serializeUser(user) });
});

sessionRouter.post("/logout", (_req, res) => {
  res.clearCookie(AUTH_COOKIE, {
    httpOnly: true,
    secure: cookieOptions.secure,
    sameSite: cookieOptions.sameSite,
    path: "/",
  });
  res.json({ ok: true });
});
