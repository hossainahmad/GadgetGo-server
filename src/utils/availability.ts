import { Types } from "mongoose";
import { HOLDING_BOOKING_STATUSES } from "../constants.js";
import { Booking } from "../models/booking.model.js";
import { ApiError } from "./ApiError.js";

/**
 * Quantity already committed to overlapping date ranges.
 *
 * A naive "quantity > 0" check lets the same unit be double-booked, and a
 * simple counter breaks the moment two bookings cover different months. This
 * sums only the bookings whose ranges intersect the requested range.
 */
export async function reservedQuantity(
  equipmentId: string | Types.ObjectId,
  startDate: Date,
  endDate: Date,
): Promise<number> {
  const rows = await Booking.aggregate<{ total: number }>([
    {
      $match: {
        equipmentId:
          typeof equipmentId === "string"
            ? new Types.ObjectId(equipmentId)
            : equipmentId,
        bookingStatus: { $in: HOLDING_BOOKING_STATUSES },
        startDate: { $lte: endDate },
        endDate: { $gte: startDate },
      },
    },
    { $group: { _id: null, total: { $sum: "$quantity" } } },
  ]);

  return rows[0]?.total ?? 0;
}

export async function assertAvailability(
  equipmentId: string,
  totalQuantity: number,
  requestedQuantity: number,
  startDate: Date,
  endDate: Date,
): Promise<void> {
  if (startDate >= endDate) {
    throw ApiError.badRequest("The rental end date must be after the start date");
  }
  if (startDate < startOfToday()) {
    throw ApiError.badRequest("The rental start date cannot be in the past");
  }

  const reserved = await reservedQuantity(equipmentId, startDate, endDate);
  const free = totalQuantity - reserved;

  if (requestedQuantity > free) {
    throw ApiError.conflict(
      free <= 0
        ? "This equipment is fully booked for the selected dates"
        : `Only ${free} unit${free === 1 ? "" : "s"} available for the selected dates`,
    );
  }
}

export function startOfToday(): Date {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return now;
}

export function parseDate(value: unknown, field: string): Date {
  if (typeof value !== "string" && !(value instanceof Date)) {
    throw ApiError.badRequest(`${field} is required`);
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw ApiError.badRequest(`${field} is not a valid date`);
  }
  return date;
}
