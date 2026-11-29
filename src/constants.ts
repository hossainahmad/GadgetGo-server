export const ROLES = ["customer", "owner", "admin"] as const;
export type Role = (typeof ROLES)[number];

export const CATEGORIES = [
  "construction",
  "photography",
  "vehicles",
  "agriculture",
  "electronics",
  "event",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const RENTAL_TYPES = ["daily", "weekly", "monthly"] as const;
export type RentalType = (typeof RENTAL_TYPES)[number];

export const EQUIPMENT_STATUSES = ["pending", "approved", "rejected"] as const;
export type EquipmentStatus = (typeof EQUIPMENT_STATUSES)[number];

export const BOOKING_STATUSES = [
  "pending",
  "confirmed",
  "active",
  "completed",
  "cancelled",
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const PAYMENT_STATUSES = ["unpaid", "paid", "refunded", "failed"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

/** Bookings in these states still hold inventory. */
export const HOLDING_BOOKING_STATUSES: BookingStatus[] = ["pending", "confirmed", "active"];

/**
 * Stripe does not settle BDT. Prices are stored and displayed in USD so that
 * the amount the customer sees is the amount Stripe charges.
 */
export const CURRENCY = "usd";
export const CURRENCY_SYMBOL = "$";

export const SERVICE_FEE_RATE = 0.05;
export const RENTAL_UNIT_DAYS: Record<RentalType, number> = {
  daily: 1,
  weekly: 7,
  monthly: 30,
};

export const CATEGORY_LABELS: Record<Category, string> = {
  construction: "Construction Equipment",
  photography: "Photography Equipment",
  vehicles: "Vehicles & Transportation",
  agriculture: "Agriculture Equipment",
  electronics: "Electronics",
  event: "Event Equipment",
};
