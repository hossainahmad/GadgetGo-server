import type { RentalType } from "../constants.js";
import { RENTAL_UNIT_DAYS, SERVICE_FEE_RATE } from "../constants.js";
import { ApiError } from "./ApiError.js";

const MS_PER_DAY = 86_400_000;

export function rentalDurationUnits(
  start: Date,
  end: Date,
  rentalType: RentalType,
): number {
  const days = Math.ceil((end.getTime() - start.getTime()) / MS_PER_DAY);
  if (days < 1) {
    throw ApiError.badRequest("The rental end date must be after the start date");
  }
  return Math.max(1, Math.ceil(days / RENTAL_UNIT_DAYS[rentalType]));
}

export interface QuoteInput {
  unitPrice: number;
  rentalType: RentalType;
  startDate: Date;
  endDate: Date;
  quantity: number;
}

export interface Quote {
  unitPrice: number;
  rentalType: RentalType;
  durationUnits: number;
  quantity: number;
  subtotal: number;
  serviceFee: number;
  total: number;
}

/** Authoritative price calculation. Never trust totals sent by the client. */
export function calculateQuote(input: QuoteInput): Quote {
  const { unitPrice, rentalType, startDate, endDate, quantity } = input;

  if (!Number.isInteger(quantity) || quantity < 1) {
    throw ApiError.badRequest("Quantity must be a whole number of at least 1");
  }
  if (unitPrice < 0) {
    throw ApiError.badRequest("Rental price cannot be negative");
  }

  const durationUnits = rentalDurationUnits(startDate, endDate, rentalType);
  const subtotal = unitPrice * durationUnits * quantity;
  const serviceFee = Math.round(subtotal * SERVICE_FEE_RATE * 100) / 100;
  const total = Math.round((subtotal + serviceFee) * 100) / 100;

  return { unitPrice, rentalType, durationUnits, quantity, subtotal, serviceFee, total };
}
