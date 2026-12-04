import { randomUUID } from "node:crypto";
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { env, isProd } from "./env.js";
import { mongoDb } from "./db.js";

const google =
  env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
    ? {
        google: {
          clientId: env.GOOGLE_CLIENT_ID,
          clientSecret: env.GOOGLE_CLIENT_SECRET,
        },
      }
    : undefined;

export const auth = betterAuth({
  appName: "GadgetGo",
  baseURL: env.BETTER_AUTH_URL,
  basePath: "/api/auth",
  secret: env.BETTER_AUTH_SECRET,

  // No `client` option: that enables transactions, which fail on a
  // single-node local mongod. Atlas is a replica set, so it can be added later.
  database: mongodbAdapter(mongoDb),

  trustedOrigins: [env.CLIENT_URL],

  emailAndPassword: {
    enabled: true,
    // The assignment explicitly excludes verification and password reset.
    requireEmailVerification: false,
    minPasswordLength: 6,
    autoSignIn: true,
  },

  ...(google ? { socialProviders: google } : {}),

  user: {
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: "customer",
        // `input: false` stops a client from signing up as an admin.
        input: false,
      },
      phone: { type: "string", required: false, input: true },
      address: { type: "string", required: false, input: true },
    },
  },

  databaseHooks: {
    user: {
      create: {
        // Google sign-ups and password sign-ups both land here, so every new
        // account gets the customer role regardless of provider.
        before: async (user) => {
          return { data: { ...user, role: "customer" } };
        },
      },
    },
  },

  advanced: {
    database: {
      // The MongoDB adapter defaults to ObjectId `_id`s, but the API treats
      // user ids as strings everywhere (JWT `sub`, ownerId, customerId).
      // Vanilla UUID strings keep both layers aligned; legacy ObjectId rows
      // are still readable through `userFilter()`.
      generateId: () => randomUUID(),
    },
    defaultCookieAttributes: {
      httpOnly: true,
      secure: isProd,
      sameSite: isProd ? "none" : "lax",
    },
  },
});

export type Auth = typeof auth;
