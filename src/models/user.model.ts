import { ObjectId } from "mongodb";
import { mongoDb } from "../config/db.js";
import type { Role } from "../constants.js";

/**
 * BetterAuth owns this collection. With `advanced.database.generateId` set it
 * stores string UUIDs, matching the string ids used across the domain models.
 * Accounts created before that change used ObjectIds, so lookups normalise the
 * id to whichever form the row actually uses.
 */
export interface UserDoc {
  _id: string | ObjectId;
  name: string;
  email: string;
  emailVerified: boolean;
  image?: string | null;
  role: Role;
  phone?: string | null;
  address?: string | null;
  banned?: boolean | null;
  createdAt: Date;
  updatedAt: Date;
}

/** The value to store in a `_id` filter for this user id. */
export function userKey(id: string): string | ObjectId {
  return /^[a-f0-9]{24}$/i.test(id) ? new ObjectId(id) : id;
}

/** Filter fragment for queries against the BetterAuth `user` collection. */
export function userFilter(id: string): { _id: string | ObjectId } {
  return { _id: userKey(id) };
}

export function usersCollection() {
  return mongoDb.collection<UserDoc>("user");
}
