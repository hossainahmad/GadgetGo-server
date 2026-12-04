import type { NextFunction, Request, Response } from "express";
import { readToken, verifyJwt } from "../utils/jwt.js";

/**
 * Attaches `req.user` when a valid token is present but never rejects.
 * Used by public endpoints that behave differently for signed-in users,
 * e.g. an owner previewing their own pending listing.
 */
export function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  const token = readToken(req);
  if (!token) return next();

  try {
    const claims = verifyJwt(token);
    req.user = {
      id: claims.sub,
      email: claims.email,
      name: claims.name,
      role: claims.role,
    };
  } catch {
    // Ignore invalid tokens on optional routes.
  }
  next();
}
