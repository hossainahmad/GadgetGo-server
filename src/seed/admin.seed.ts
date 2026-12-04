import { auth } from "../config/auth.js";
import { connectDatabase, disconnectDatabase } from "../config/db.js";
import { env } from "../config/env.js";
import { Review } from "../models/review.model.js";
import { usersCollection } from "../models/user.model.js";

const REVIEWS = [
  {
    name: "Nusrat Jahan",
    role: "Wedding photographer",
    rating: 5,
    comment:
      "Booked two bodies and a 70-200 for a three-day wedding. The owner confirmed in under an hour and everything arrived in the cases, charged and clean.",
  },
  {
    name: "Tanvir Ahmed",
    role: "Site engineer",
    rating: 5,
    comment:
      "We needed a plate compactor for a single weekend. The daily rate was honest and the availability calendar actually matched reality — no double bookings.",
  },
  {
    name: "Farhana Kabir",
    role: "Event producer",
    rating: 4,
    comment:
      "Rented a projector and PA system for a launch event. Checkout through Stripe took a minute and the receipt was in my dashboard immediately.",
  },
  {
    name: "Rakib Hasan",
    role: "Agri cooperative",
    rating: 5,
    comment:
      "We rent a power tiller every season instead of buying one. Splitting the cost across four farmers is the reason this works for us.",
  },
];

async function seedAdmin() {
  const email = env.ADMIN_EMAIL;
  const password = env.ADMIN_PASSWORD;

  if (!email || !password) {
    console.warn(
      "[seed] ADMIN_EMAIL / ADMIN_PASSWORD not set — skipping admin creation",
    );
    return;
  }

  const existing = await usersCollection().findOne({ email });

  if (existing) {
    await usersCollection().updateOne(
      { _id: existing._id },
      { $set: { role: "admin", updatedAt: new Date() } },
    );
    console.log(`[seed] existing user ${email} promoted to admin`);
    return;
  }

  const result = await auth.api.signUpEmail({
    body: { email, password, name: "GadgetGo Admin" },
  });

  if (!result?.user?.id) {
    throw new Error("BetterAuth did not return a user when seeding the admin");
  }

  await usersCollection().updateOne(
    { _id: result.user.id },
    { $set: { role: "admin", emailVerified: true, updatedAt: new Date() } },
  );

  console.log(`[seed] admin created: ${email}`);
}

async function seedReviews() {
  const count = await Review.countDocuments({ featured: true });
  if (count >= 4) {
    console.log(`[seed] ${count} featured reviews already present`);
    return;
  }

  await Review.insertMany(
    REVIEWS.map((review) => ({
      ...review,
      userId: "seed",
      featured: true,
    })),
  );
  console.log(`[seed] inserted ${REVIEWS.length} featured reviews`);
}

async function main() {
  await connectDatabase();
  await seedAdmin();
  await seedReviews();
  await disconnectDatabase();
  console.log("[seed] done");
}

main().catch(async (error) => {
  console.error("[seed] failed", error);
  await disconnectDatabase().catch(() => undefined);
  process.exit(1);
});
