/** Shared types/helpers for the stop pipeline (fetch-*-stops.ts → build-stops.ts). */
import { readFile, writeFile } from "node:fs/promises";
import type { StopCategory } from "../src/data/stopCategories.ts";

export type StopSource = "manual" | "osm" | "overture";

/** Normalized candidate stop, as written to data/sources/*.json. */
export interface RawStop {
  id: string; // e.g. "osm/node/123", "overture/<gers id>", "manual/mz-baric"
  source: StopSource;
  category: StopCategory;
  name: string | null;
  lon: number;
  lat: number;
  confidence?: number; // Overture only, 0..1
  notes?: string;
}

export const sourceFile = (source: StopSource) =>
  new URL(`../data/sources/${source}-stops.json`, import.meta.url);

export async function writeSource(source: StopSource, stops: RawStop[]) {
  await writeFile(sourceFile(source), JSON.stringify(stops, null, 1) + "\n");
  console.log(`Wrote ${stops.length} ${source} stops to ${sourceFile(source).pathname}`);
  logCounts(stops);
}

export async function readSource(source: StopSource): Promise<RawStop[]> {
  try {
    return JSON.parse(await readFile(sourceFile(source), "utf8")) as RawStop[];
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      console.warn(`  (no ${source} source file — run npm run fetch-stops:${source})`);
      return [];
    }
    throw err;
  }
}

export function logCounts(stops: { category: StopCategory }[]) {
  const counts: Partial<Record<StopCategory, number>> = {};
  for (const s of stops) counts[s.category] = (counts[s.category] ?? 0) + 1;
  for (const [cat, n] of Object.entries(counts)) console.log(`  ${cat}: ${n}`);
}

export const MZ_NAME = /mesna zajednica|месна заједница|^MZ |^МЗ /i;
export const DK_NAME = /dom kulture|дом културе/i;
