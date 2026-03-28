import { readFile } from "fs/promises";
import path from "path";

import type { Hospital, Incident } from "../../../shared/types/incident";
import { enrichIncident } from "../services/enrichIncident";

const DATA_DIRECTORY = path.resolve(process.cwd(), "../data");

async function readJsonFile<T>(fileName: string): Promise<T> {
  const filePath = path.join(DATA_DIRECTORY, fileName);
  const fileContents = await readFile(filePath, "utf-8");

  return JSON.parse(fileContents) as T;
}

async function main(): Promise<void> {
  try {
    const hospitals = await readJsonFile<Hospital[]>("hospitals.json");
    const incidents = await readJsonFile<Incident[]>("mockIncidents.json");

    if (hospitals.length === 0) {
      console.error("No hospitals found in hospitals.json.");
      return;
    }

    if (incidents.length === 0) {
      console.error("No incidents found in mockIncidents.json.");
      return;
    }

    const selectedIncident = incidents[0];
    const enrichedIncident = await enrichIncident(selectedIncident, hospitals);

    console.log(JSON.stringify(enrichedIncident, null, 2));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error(`Failed to run enrichment demo: ${message}`);
  }
}

void main();