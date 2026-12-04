import Stripe from "stripe";
import { env } from "./env.js";
import { ApiError } from "../utils/ApiError.js";

let client: Stripe | null = null;

export function getStripe(): Stripe {
  if (!env.STRIPE_SECRET_KEY) {
    throw new ApiError(
      503,
      "Payments are not configured on this server. Add STRIPE_SECRET_KEY to enable checkout.",
    );
  }
  if (!client) {
    client = new Stripe(env.STRIPE_SECRET_KEY);
  }
  return client;
}

export const stripeEnabled = Boolean(env.STRIPE_SECRET_KEY);
