import jwt, { type SignOptions } from "jsonwebtoken";
import type { Request } from "express";
import { env } from "../config/env.js";
import type { Role } from "../constants.js";
import type { UserDoc } from "../models/user.model.js";

export const AUTH_COOKIE = "gg_token";

export interface JwtClaims {
  sub: string;
  email: string;
  name: string;
  role: Role;
}

export function signToken(user: UserDoc): string {
  const claims: JwtClaims = {
    sub: String(user._id),
    email: user.email,
    name: user.name,
    role: user.role ?? "customer",
  };
  return jwt.sign(claims, env.BETTER_AUTH_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as SignOptions["expiresIn"],
    issuer: "gadgetgo",
  });
}

export function verifyJwt(token: string): JwtClaims {
  const payload = jwt.verify(token, env.BETTER_AUTH_SECRET, {
    issuer: "gadgetgo",
  });
  if (typeof payload === "string") {
    throw new Error("Malformed token payload");
  }
  return {
    sub: String(payload.sub),
    email: String(payload.email ?? ""),
    name: String(payload.name ?? ""),
    role: (payload.role as Role) ?? "customer",
  };
}

/** Cookie first (browser), Authorization header second (curl / Postman). */
export function readToken(req: Request): string | null {
  const fromCookie = req.cookies?.[AUTH_COOKIE];
  if (typeof fromCookie === "string" && fromCookie.length > 0) {
    return fromCookie;
  }
  const header = req.headers.authorization;
  if (header?.startsWith("Bearer ")) {
    const value = header.slice(7).trim();
    return value.length > 0 ? value : null;
  }
  return null;
}

export const cookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  // Vercel ↔ Render is cross-site, so production needs SameSite=None + Secure.
  sameSite: env.NODE_ENV === "production" ? ("none" as const) : ("lax" as const),
  path: "/",
  maxAge: 7 * 24 * 60 * 60 * 1000,
};
