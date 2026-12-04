import type { NextFunction, Request, Response } from "express";
import type { Role } from "../constants.js";
import { ApiError } from "../utils/ApiError.js";
import { readToken, verifyJwt } from "../utils/jwt.js";

/**
 * Challenge 2 — every protected route passes through here first.
 * Verifies the JWT signature and attaches the claims to `req.user`.
 */
export function verifyToken(req: Request, _res: Response, next: NextFunction) {
  const token = readToken(req);
  if (!token) {
    return next(ApiError.unauthorized("You must be signed in to do that"));
  }

  try {
    const claims = verifyJwt(token);
    req.user = {
      id: claims.sub,
      email: claims.email,
      name: claims.name,
      role: claims.role,
    };
    next();
  } catch {
    next(ApiError.unauthorized("Your session has expired. Please sign in again."));
  }
}

export function verifyRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(ApiError.unauthorized());
    }
    if (!roles.includes(req.user.role)) {
      return next(
        ApiError.forbidden(
          `This action requires one of these roles: ${roles.join(", ")}`,
        ),
      );
    }
    next();
  };
}

export const verifyCustomer = verifyRole("customer");
export const verifyOwner = verifyRole("owner");
export const verifyAdmin = verifyRole("admin");
/** The brief names this middleware `verifyRenter`; it is the customer check. */
export const verifyRenter = verifyCustomer;

/** Admin or the owner of the resource — checked inside the handler. */
export const verifyOwnerOrAdmin = verifyRole("owner", "admin");
