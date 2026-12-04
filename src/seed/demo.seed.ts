import { auth } from "../config/auth.js";
import { connectDatabase, disconnectDatabase } from "../config/db.js";
import { env } from "../config/env.js";
import { Equipment } from "../models/equipment.model.js";
import { usersCollection } from "../models/user.model.js";

/**
 * Demo catalogue for a fresh deployment. Idempotent: listings whose slug
 * already exists are left untouched, so re-running never clobbers edits.
 */
const IMAGES = {
  camera:
    "https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=1200&q=80",
  cameraBody:
    "https://images.unsplash.com/photo-1495707902641-75cac588d2e9?auto=format&fit=crop&w=1200&q=80",
  drone:
    "https://images.unsplash.com/photo-1473968512647-3e447244af8f?auto=format&fit=crop&w=1200&q=80",
  compactor:
    "https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=1200&q=80",
  scaffold:
    "https://images.unsplash.com/photo-1541888946425-d81bb19240f5?auto=format&fit=crop&w=1200&q=80",
  tractor:
    "https://images.unsplash.com/photo-1592982537447-7440770cbfc9?auto=format&fit=crop&w=1200&q=80",
  van: "https://images.unsplash.com/photo-1543465077-db45d34b88a5?auto=format&fit=crop&w=1200&q=80",
  projector:
    "https://images.unsplash.com/photo-1478720568477-152d9b164e26?auto=format&fit=crop&w=1200&q=80",
} as const;

const LISTINGS = [
  {
    slug: "demo-full-frame-camera-kit",
    name: "Full-Frame Mirrorless Camera Kit",
    category: "photography",
    location: "Dhanmondi, Dhaka",
    price: 85,
    rentalType: "daily",
    quantity: 2,
    brand: "Sony",
    model: "A7 IV",
    image: IMAGES.camera,
    description:
      "Body, 24-70mm zoom, two batteries and a 128GB card in a hard case. Ideal for weddings, portraits and short commercial shoots.",
    terms:
      "Valid ID required. A refundable deposit applies. Late returns are charged at the daily rate.",
    ratingAvg: 4.9,
    reviewCount: 18,
  },
  {
    slug: "demo-mirrorless-backup-body",
    name: "Mirrorless Camera Body — Backup Kit",
    category: "photography",
    location: "Gulshan, Dhaka",
    price: 55,
    rentalType: "weekly",
    quantity: 3,
    brand: "Canon",
    model: "EOS R6",
    image: IMAGES.cameraBody,
    description:
      "A second body for multi-angle coverage, with two batteries and a charger. Pairs with our full-frame kit.",
    terms: "Return with a full charge. Sensor damage is charged at replacement cost.",
    ratingAvg: 4.7,
    reviewCount: 9,
  },
  {
    slug: "demo-survey-drone-4k",
    name: "Survey Drone — 4K Mapping",
    category: "electronics",
    location: "Banani, Dhaka",
    price: 120,
    rentalType: "daily",
    quantity: 1,
    brand: "DJI",
    model: "Mavic 3 Pro",
    image: IMAGES.drone,
    description:
      "Three spare batteries, a controller and a hard case. Suitable for site surveys, roof inspections and event coverage.",
    terms:
      "Operator must hold a valid drone permit. Flight time is capped at 40 minutes per battery.",
    ratingAvg: 4.8,
    reviewCount: 12,
  },
  {
    slug: "demo-plate-compactor",
    name: "Plate Compactor — 5.5 HP",
    category: "construction",
    location: "Tejgaon, Dhaka",
    price: 95,
    rentalType: "daily",
    quantity: 2,
    brand: "Wacker",
    model: "WP1550",
    image: IMAGES.compactor,
    description:
      "Petrol plate compactor for paving, trench backfill and driveway work. Delivered with a full tank and ear protection.",
    terms: "Fuel is charged separately. Delivery within Dhaka is included.",
    ratingAvg: 4.6,
    reviewCount: 21,
  },
  {
    slug: "demo-mobile-scaffold-tower",
    name: "Mobile Scaffold Tower — 6 m",
    category: "construction",
    location: "Mirpur, Dhaka",
    price: 70,
    rentalType: "weekly",
    quantity: 4,
    brand: "Scafom",
    model: "RS-Tower",
    image: IMAGES.scaffold,
    description:
      "Galvanised tower with castors, guardrails and outriggers. Reaches six metres and fits through a standard doorway.",
    terms: "Must be assembled by two people. Inspection sheet included.",
    ratingAvg: 4.5,
    reviewCount: 7,
  },
  {
    slug: "demo-compact-utility-tractor",
    name: "Compact Utility Tractor — 45 HP",
    category: "agriculture",
    location: "Savar, Dhaka",
    price: 180,
    rentalType: "daily",
    quantity: 1,
    brand: "Mahindra",
    model: "Jivo 245",
    image: IMAGES.tractor,
    description:
      "Four-wheel-drive tractor with a plough and trailer. Popular with cooperatives that share a machine between farms.",
    terms: "Operator licence required. Fuel and transport are billed at cost.",
    ratingAvg: 4.9,
    reviewCount: 15,
  },
  {
    slug: "demo-cargo-van-12ft",
    name: "Cargo Van — 12 ft",
    category: "vehicles",
    location: "Uttara, Dhaka",
    price: 110,
    rentalType: "daily",
    quantity: 2,
    brand: "Toyota",
    model: "HiAce",
    image: IMAGES.van,
    description:
      "Twelve-foot cargo space with tie-down rails, ideal for moving furniture, event gear or equipment between sites.",
    terms:
      "Driver is included for the first 100 km. Additional kilometres are charged per km.",
    ratingAvg: 4.7,
    reviewCount: 26,
  },
  {
    slug: "demo-4k-laser-projector",
    name: "4K Laser Projector — 5000 Lumens",
    category: "event",
    location: "Mohammadpur, Dhaka",
    price: 65,
    rentalType: "daily",
    quantity: 3,
    brand: "Epson",
    model: "EB-PU1007B",
    image: IMAGES.projector,
    description:
      "Bright 4K projector for conferences, screenings and launches. Comes with a screen, HDMI cabling and a remote.",
    terms: "Bulb hours are logged. A technician can be added for an extra fee.",
    ratingAvg: 4.8,
    reviewCount: 11,
  },
] as const;

async function seedOwner(): Promise<string> {
  const email = env.OWNER_EMAIL;
  const password = env.OWNER_PASSWORD;

  if (!email || !password) {
    console.warn(
      "[demo-seed] OWNER_EMAIL / OWNER_PASSWORD not set — skipping demo owner creation",
    );
    process.exit(1);
  }

  const profile = {
    role: "owner" as const,
    emailVerified: true,
    name: "Rahman Rentals",
    phone: "+880 1711 000 111",
    address: "House 12, Road 7, Dhanmondi, Dhaka 1205",
    updatedAt: new Date(),
  };

  const existing = await usersCollection().findOne({ email });

  if (existing) {
    await usersCollection().updateOne({ _id: existing._id }, { $set: profile });
    console.log(
      `[demo-seed] existing user ${email} promoted to owner (password unchanged)`,
    );
    return String(existing._id);
  }

  const result = await auth.api.signUpEmail({
    body: { email, password, name: profile.name },
  });

  if (!result?.user?.id) {
    throw new Error("BetterAuth did not return a user when seeding the demo owner");
  }

  await usersCollection().updateOne({ _id: result.user.id }, { $set: profile });
  console.log(`[demo-seed] owner created: ${email}`);
  return result.user.id;
}

async function seedListings(ownerId: string): Promise<void> {
  let created = 0;

  for (const listing of LISTINGS) {
    const result = await Equipment.updateOne(
      { slug: listing.slug },
      {
        $setOnInsert: {
          ownerId,
          name: listing.name,
          slug: listing.slug,
          description: listing.description,
          category: listing.category,
          location: listing.location,
          price: listing.price,
          rentalType: listing.rentalType,
          quantity: listing.quantity,
          condition: "excellent",
          brand: listing.brand,
          model: listing.model,
          images: [listing.image],
          terms: listing.terms,
          status: "approved",
          ratingAvg: listing.ratingAvg,
          reviewCount: listing.reviewCount,
        },
      },
      { upsert: true },
    );

    if (result.upsertedCount > 0) created += 1;
  }

  console.log(
    `[demo-seed] ${created} new listings inserted, ${LISTINGS.length - created} already present`,
  );
}

async function main() {
  await connectDatabase();
  const ownerId = await seedOwner();
  await seedListings(ownerId);
  await disconnectDatabase();
  console.log("[demo-seed] done");
}

main().catch(async (error) => {
  console.error("[demo-seed] failed", error);
  await disconnectDatabase().catch(() => undefined);
  process.exit(1);
});
