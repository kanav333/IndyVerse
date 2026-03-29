import mongoose from "mongoose";
import { log } from "../utils/logger.js";

export async function connectDb(uri: string): Promise<void> {
  mongoose.set("strictQuery", true);
  try {
    await mongoose.connect(uri);
    log.info("MongoDB connected");
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (
      msg.includes("whitelist") ||
      msg.includes("Could not connect to any servers") ||
      msg.includes("IP that isn")
    ) {
      log.error(
        "Atlas blocked the connection or could not reach the cluster. Your Mac Wi‑Fi 'IP Address' is often NOT the public IP MongoDB sees. Run: npm run atlas:public-ip — then add that IP in Atlas → Network Access (or 0.0.0.0/0 for hackathon-only testing)."
      );
    }
    throw err;
  }
}

export async function disconnectDb(): Promise<void> {
  await mongoose.disconnect();
  log.info("MongoDB disconnected");
}
