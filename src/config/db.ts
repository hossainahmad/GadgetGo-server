import mongoose from "mongoose";
import { MongoClient } from "mongodb";
import { env } from "./env.js";

/**
 * BetterAuth's MongoDB adapter needs a native driver handle, while the domain
 * models use Mongoose. They share the same database but keep separate pools,
 * which is fine at this scale and keeps the two layers independent.
 */
export const mongoClient = new MongoClient(env.MONGODB_URI);
export const mongoDb = mongoClient.db(env.MONGODB_DB);

let connectionPromise: Promise<void> | undefined;

export function connectDatabase(): Promise<void> {
  if (mongoose.connection.readyState === 1) return Promise.resolve();

  if (!connectionPromise) {
    connectionPromise = (async () => {
      await mongoClient.connect();
      await mongoose.connect(env.MONGODB_URI, { dbName: env.MONGODB_DB });
      console.log(`[db] connected to ${mongoDb.databaseName}`);
    })().catch((error: unknown) => {
      connectionPromise = undefined;
      throw error;
    });
  }

  return connectionPromise;
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
  await mongoClient.close();
  connectionPromise = undefined;
}
