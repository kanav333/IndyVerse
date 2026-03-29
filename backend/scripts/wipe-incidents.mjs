/**
 * Wipe all incidents + reset the counter so the dashboard starts fresh.
 * Run: node scripts/wipe-incidents.mjs
 */
import "dotenv/config";
import mongoose from "mongoose";

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error("MONGODB_URI not set in backend/.env");
  process.exit(1);
}

await mongoose.connect(uri);
console.log("Connected to MongoDB");

const incidentResult = await mongoose.connection.db.collection("incidents").deleteMany({});
console.log(`Deleted ${incidentResult.deletedCount} incidents`);

try {
  const counterResult = await mongoose.connection.db.collection("counters").deleteMany({});
  console.log(`Deleted ${counterResult.deletedCount} counters (ID will restart from INC-100)`);
} catch {
  console.log("No counters collection — skip");
}

await mongoose.disconnect();
console.log("Done — dashboard is clean. Restart frontend to see empty state.");
