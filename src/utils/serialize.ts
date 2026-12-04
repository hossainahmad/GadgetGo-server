import type { Types } from "mongoose";
import type { UserDoc } from "../models/user.model.js";

export interface PublicOwner {
  id: string;
  name: string;
  image: string | null;
  createdAt: Date | string;
}

export function serializeUser(user: UserDoc) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    image: user.image ?? null,
    role: user.role ?? "customer",
    phone: user.phone ?? null,
    address: user.address ?? null,
    createdAt: user.createdAt,
  };
}

export function serializeOwner(user: UserDoc | null | undefined): PublicOwner | null {
  if (!user) return null;
  return {
    id: String(user._id),
    name: user.name,
    image: user.image ?? null,
    createdAt: user.createdAt,
  };
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export function serializeEquipment(doc: any, owner?: UserDoc | null) {
  return {
    id: String(doc._id),
    name: doc.name,
    slug: doc.slug,
    description: doc.description,
    category: doc.category,
    location: doc.location,
    price: doc.price,
    rentalType: doc.rentalType,
    quantity: doc.quantity,
    condition: doc.condition ?? "good",
    brand: doc.brand ?? "",
    model: doc.model ?? "",
    images: doc.images ?? [],
    terms: doc.terms ?? "",
    status: doc.status,
    rejectionReason: doc.rejectionReason ?? "",
    ratingAvg: doc.ratingAvg ?? 0,
    reviewCount: doc.reviewCount ?? 0,
    ownerId: doc.ownerId,
    owner: serializeOwner(owner),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export function serializeBooking(
  doc: any,
  customer?: UserDoc | null,
  owner?: UserDoc | null,
) {
  return {
    id: String(doc._id),
    customerId: doc.customerId,
    ownerId: doc.ownerId,
    equipmentId: String(doc.equipmentId),
    equipmentName: doc.equipmentName,
    equipmentImage: doc.equipmentImage ?? "",
    customer: serializeOwner(customer),
    owner: serializeOwner(owner),
    startDate: doc.startDate,
    endDate: doc.endDate,
    quantity: doc.quantity,
    contactNumber: doc.contactNumber,
    deliveryAddress: doc.deliveryAddress,
    notes: doc.notes ?? "",
    unitPrice: doc.unitPrice,
    rentalType: doc.rentalType,
    durationUnits: doc.durationUnits,
    subtotal: doc.subtotal,
    serviceFee: doc.serviceFee,
    total: doc.total,
    paymentStatus: doc.paymentStatus,
    bookingStatus: doc.bookingStatus,
    createdAt: doc.createdAt,
  };
}

export function serializeReview(doc: any) {
  return {
    id: String(doc._id),
    name: doc.name,
    role: doc.role ?? "",
    rating: doc.rating,
    comment: doc.comment,
    createdAt: doc.createdAt,
  };
}

/** Bulk-load users by id so list endpoints do not issue N queries. */
export async function loadUsersByIds(
  ids: string[],
): Promise<Map<string, UserDoc>> {
  const { userKey, usersCollection } = await import("../models/user.model.js");
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) return new Map();
  const users = await usersCollection()
    .find({ _id: { $in: unique.map(userKey) } })
    .toArray();
  return new Map(users.map((user) => [String(user._id), user]));
}

export function objectId(value: Types.ObjectId | string): string {
  return String(value);
}
