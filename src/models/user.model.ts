import { mongoDb } from "../config/db";
import type { Role } from "../constants";

/**
 * BetterAuth owns this collection and uses string `_id`s, so it is accessed
 * through the native driver rather than Mongoose (whose ObjectId default would
 * silently break lookups).
 */
export interface UserDoc {
  _id: string;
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

export function usersCollection() {
  return mongoDb.collection<UserDoc>("user");
}
