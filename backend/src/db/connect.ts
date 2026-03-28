import mongoose from "mongoose";
import { log } from "../utils/logger.js";

export async function connectDb(uri: string): Promise<void> {
  mongoose.set("strictQuery", true);
  await mongoose.connect(uri);
  log.info("MongoDB connected");
}

export async function disconnectDb(): Promise<void> {
  await mongoose.disconnect();
  log.info("MongoDB disconnected");
}
