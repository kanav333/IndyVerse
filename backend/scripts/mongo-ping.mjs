#!/usr/bin/env node
/**
 * Tests MONGODB_URI from backend/.env (run from backend/: npm run mongo:ping).
 * Fails fast with the same errors as the app — use to verify Atlas vs local Mongo.
 */
import "dotenv/config";
import mongoose from "mongoose";

const uri = process.env.MONGODB_URI?.trim();
if (!uri) {
  console.error("Set MONGODB_URI in backend/.env");
  process.exit(1);
}

const redacted = uri.replace(/\/\/([^:]+):([^@]+)@/, "//$1:***@");
console.log("Trying:", redacted);

try {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
  console.log("OK — MongoDB accepted the connection.");
  await mongoose.disconnect();
  process.exit(0);
} catch (e) {
  console.error("FAILED:", e instanceof Error ? e.message : e);
  console.error(`
If Atlas: Security → Network Access → add 0.0.0.0/0 or your current IP, wait 2 min.
If stuck: use local Mongo instead — see backend/.env.example (Local dev with Docker).
`);
  process.exit(1);
}
