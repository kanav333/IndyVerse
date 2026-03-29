import { Counter } from "../models/Counter.js";

/** Human-readable IDs: INC-101, INC-102, … */
export async function nextIncidentId(): Promise<string> {
  const doc = await Counter.findOneAndUpdate(
    { key: "incident" },
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  const n = doc?.seq ?? 1;
  return `INC-${100 + n}`;
}
