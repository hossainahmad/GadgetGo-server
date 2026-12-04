import { Router } from "express";
import { verifyAdmin, verifyOwner, verifyToken } from "../middleware/verifyToken.js";
import { Booking } from "../models/booking.model.js";
import { Equipment } from "../models/equipment.model.js";
import { Payment } from "../models/payment.model.js";
import { usersCollection } from "../models/user.model.js";

export const analyticsRouter = Router();

interface MonthlyRow {
  _id: { year: number; month: number };
  revenue?: number;
  bookings?: number;
}

function monthKey(year: number, month: number) {
  return `${year}-${String(month).padStart(2, "0")}`;
}

function lastTwelveMonths(): string[] {
  const keys: string[] = [];
  const now = new Date();
  for (let offset = 11; offset >= 0; offset -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    keys.push(monthKey(date.getFullYear(), date.getMonth() + 1));
  }
  return keys;
}

/** Challenge 3 — platform-wide analytics for the admin dashboard. */
analyticsRouter.get("/admin", verifyToken, verifyAdmin, async (_req, res) => {
  const [
    totalUsers,
    totalOwners,
    totalEquipment,
    pendingApprovals,
    totalBookings,
    completedRentals,
    revenueAgg,
    revenueByMonth,
    bookingsByMonth,
  ] = await Promise.all([
    usersCollection().countDocuments({}),
    usersCollection().countDocuments({ role: "owner" }),
    Equipment.countDocuments({}),
    Equipment.countDocuments({ status: "pending" }),
    Booking.countDocuments({}),
    Booking.countDocuments({ bookingStatus: "completed" }),
    Payment.aggregate<{ total: number }>([
      { $match: { status: "paid" } },
      { $group: { _id: null, total: { $sum: "$amount" } } },
    ]),
    Payment.aggregate<MonthlyRow>([
      { $match: { status: "paid" } },
      {
        $group: {
          _id: { year: { $year: "$createdAt" }, month: { $month: "$createdAt" } },
          revenue: { $sum: "$amount" },
        },
      },
    ]),
    Booking.aggregate<MonthlyRow>([
      {
        $group: {
          _id: { year: { $year: "$createdAt" }, month: { $month: "$createdAt" } },
          bookings: { $sum: 1 },
        },
      },
    ]),
  ]);

  const revenueMap = new Map(
    revenueByMonth.map((row) => [
      monthKey(row._id.year, row._id.month),
      row.revenue ?? 0,
    ]),
  );
  const bookingMap = new Map(
    bookingsByMonth.map((row) => [
      monthKey(row._id.year, row._id.month),
      row.bookings ?? 0,
    ]),
  );

  res.json({
    totalUsers,
    totalOwners,
    totalEquipment,
    pendingApprovals,
    totalBookings,
    completedRentals,
    totalRevenue: revenueAgg[0]?.total ?? 0,
    monthly: lastTwelveMonths().map((month) => ({
      month,
      revenue: revenueMap.get(month) ?? 0,
      bookings: bookingMap.get(month) ?? 0,
    })),
  });
});

/** Challenge 3 — per-owner performance for the owner dashboard. */
analyticsRouter.get("/owner", verifyToken, verifyOwner, async (req, res) => {
  const ownerId = req.user!.id;

  const [totalEquipment, activeListings, completedRentals, earningsAgg, earningsByMonth] =
    await Promise.all([
      Equipment.countDocuments({ ownerId }),
      Equipment.countDocuments({ ownerId, status: "approved" }),
      Booking.countDocuments({ ownerId, bookingStatus: "completed" }),
      Payment.aggregate<{ total: number }>([
        { $match: { ownerId, status: "paid" } },
        { $group: { _id: null, total: { $sum: "$amount" } } },
      ]),
      Payment.aggregate<MonthlyRow>([
        { $match: { ownerId, status: "paid" } },
        {
          $group: {
            _id: { year: { $year: "$createdAt" }, month: { $month: "$createdAt" } },
            revenue: { $sum: "$amount" },
          },
        },
      ]),
    ]);

  const earningsMap = new Map(
    earningsByMonth.map((row) => [
      monthKey(row._id.year, row._id.month),
      row.revenue ?? 0,
    ]),
  );

  res.json({
    totalEquipment,
    activeListings,
    completedRentals,
    totalEarnings: earningsAgg[0]?.total ?? 0,
    monthly: lastTwelveMonths().map((month) => ({
      month,
      earnings: earningsMap.get(month) ?? 0,
      bookings: 0,
    })),
  });
});
