/**
 * Merges stop sources into public/data/stops.geojson:
 *   data/manual-stops.json  (hand-edited, highest priority)
 *   data/sources/osm-stops.json       (npm run fetch-stops:osm)
 *   data/sources/overture-stops.json  (npm run fetch-stops:overture)
 *
 * - Removes duplicates within and across sources (same category, close together, similar name).
 * - Enforces MAX_STOPS (pamphlet capacity of both cars), dropping lowest-priority categories first.
 *
 * Run: npm run build-stops
 */
import { readFile, writeFile } from "node:fs/promises";
import { STOP_CATEGORIES, type StopCategory } from "../src/data/stopCategories.ts";
import { logCounts, readSource, type RawStop, type StopSource } from "./stops-common.ts";
import { round6 } from "./overpass.ts";

/** 2 cars × 300 pamphlets, one pamphlet per stop. */
const MAX_STOPS = 600;

/** Barič center (lon, lat) — when trimming, stops farthest from here go first. */
const CENTER: [number, number] = [20.258, 44.648];

/** Same category within this distance → always a duplicate (same building, different source). */
const DUP_ALWAYS_M = 30;
/** Same category within this distance and similar names → duplicate (e.g. bus stops on both sides of a road). */
const DUP_SIMILAR_NAME_M = 150;
/**
 * Wider radius for categories that are ~unique per village. Overture (Meta) coordinates can be
 * a few hundred metres off from OSM, so the same church otherwise shows up twice.
 */
const DUP_SIMILAR_NAME_UNIQUE_M = 500;
const UNIQUE_CATEGORIES = new Set<StopCategory>(["church", "mesna_zajednica", "dom_kulture"]);

/** Earlier wins when two records are duplicates. */
const SOURCE_PRIORITY: StopSource[] = ["manual", "osm", "overture"];

/** When over MAX_STOPS, trim from the end of this list first. */
const CATEGORY_PRIORITY: StopCategory[] = [
  "aid_post", "mesna_zajednica", "dom_kulture", "health", "church", "grocery", "bus_stop",
];

const MANUAL_FILE = new URL("../data/manual-stops.json", import.meta.url);
const OUT_FILE = new URL("../public/data/stops.geojson", import.meta.url);

// ---------- helpers ----------

function haversineM(a: [number, number], b: [number, number]) {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLon = toRad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const CYR: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", ђ: "dj", е: "e", ж: "z", з: "z", и: "i", ј: "j", к: "k",
  л: "l", љ: "lj", м: "m", н: "n", њ: "nj", о: "o", п: "p", р: "r", с: "s", т: "t", ћ: "c", у: "u",
  ф: "f", х: "h", ц: "c", ч: "c", џ: "dz", ш: "s",
};

/** Lowercase, Cyrillic → Latin, strip diacritics and punctuation. */
function normalizeName(name: string) {
  return name
    .toLowerCase()
    .replace(/[а-яђјљњћџ]/g, (ch) => CYR[ch] ?? ch)
    .replace(/đ/g, "dj")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Words too common to tell two places apart (compared after normalizeName). */
const GENERIC_WORDS = new Set([
  "crkva", "hram", "sv", "sveti", "svete", "svetog", "svetih", "presvete", "u",
  "apoteka", "ambulanta", "ordinacija", "dr", "doo", "market", "mini", "trgovina", "prodavnica",
  "mesna", "zajednica", "mz", "dom", "kulture", "obrenovac", "baric",
]);

const distinctive = (name: string) =>
  normalizeName(name).split(" ").filter((t) => t && !GENERIC_WORDS.has(t)).join(" ");

function namesSimilar(a: string | null, b: string | null) {
  if (!a || !b) return !a && !b; // both unnamed counts as similar
  let na = distinctive(a);
  let nb = distinctive(b);
  if (!na || !nb) {
    // Name is only generic words (e.g. "Apoteka") — fall back to the full name.
    na = normalizeName(a);
    nb = normalizeName(b);
  }
  if (na === nb || na.includes(nb) || nb.includes(na)) return true;
  const ta = new Set(na.split(" ").filter((t) => t.length > 2));
  const tb = nb.split(" ").filter((t) => t.length > 2);
  const shared = tb.filter((t) => ta.has(t)).length;
  return shared > 0 && shared >= Math.min(ta.size, tb.length) / 2;
}

// ---------- manual stops ----------

interface ManualStop {
  id: string;
  name: string;
  category: StopCategory;
  lat: number;
  lon: number;
  notes?: string;
}

interface ManualFile {
  stops: ManualStop[];
  /** Source record ids to drop, e.g. "overture/<id>" or "osm/node/123" (wrong location, closed, irrelevant). */
  exclude?: string[];
}

async function readManual(): Promise<{ stops: RawStop[]; exclude: Set<string> }> {
  const { stops, exclude = [] } = JSON.parse(await readFile(MANUAL_FILE, "utf8")) as ManualFile;
  const ids = new Set<string>();
  const parsed = stops.map((s, i): RawStop => {
    const where = `manual-stops.json stops[${i}]${s.id ? ` (${s.id})` : ""}`;
    if (!s.id || ids.has(s.id)) throw new Error(`${where}: missing or duplicate id`);
    ids.add(s.id);
    if (!STOP_CATEGORIES.includes(s.category)) throw new Error(`${where}: unknown category "${s.category}"`);
    if (!(Math.abs(s.lat - 44.6) < 1 && Math.abs(s.lon - 20.3) < 1))
      throw new Error(`${where}: lat/lon look wrong (${s.lat}, ${s.lon}) — lat should be ~44.6, lon ~20.3`);
    return {
      id: `manual/${s.id}`, source: "manual", category: s.category, name: s.name,
      lat: s.lat, lon: s.lon, notes: s.notes,
    };
  });
  return { stops: parsed, exclude: new Set(exclude) };
}

// ---------- main ----------

interface MergedStop extends RawStop {
  sources: string[]; // ids of all records merged into this one
}

async function main() {
  const manual = await readManual();
  const bySource: Record<StopSource, RawStop[]> = {
    manual: manual.stops,
    osm: await readSource("osm"),
    overture: await readSource("overture"),
  };
  for (const src of SOURCE_PRIORITY) console.log(`${src}: ${bySource[src].length} records`);

  if (manual.exclude.size) {
    const seen = new Set<string>();
    for (const src of SOURCE_PRIORITY) {
      bySource[src] = bySource[src].filter((s) => !(manual.exclude.has(s.id) && seen.add(s.id)));
    }
    console.log(`Excluded ${seen.size} records listed in manual-stops.json`);
    for (const id of manual.exclude) if (!seen.has(id)) console.warn(`  exclude id not found: ${id}`);
  }

  // Dedupe: walk sources in priority order; a record merges into an existing one if it's a duplicate.
  const merged: MergedStop[] = [];
  let dupCount = 0;
  for (const src of SOURCE_PRIORITY) {
    for (const s of bySource[src]) {
      const dup = merged.find((m) => {
        if (m.category !== s.category) return false;
        const d = haversineM([m.lon, m.lat], [s.lon, s.lat]);
        const nameRadius = UNIQUE_CATEGORIES.has(s.category) ? DUP_SIMILAR_NAME_UNIQUE_M : DUP_SIMILAR_NAME_M;
        return d < DUP_ALWAYS_M || (d < nameRadius && namesSimilar(m.name, s.name));
      });
      if (dup) {
        dupCount++;
        dup.sources.push(s.id);
        dup.name ??= s.name; // fill a missing name from a lower-priority source
      } else {
        merged.push({ ...s, sources: [s.id] });
      }
    }
  }
  console.log(`Merged ${dupCount} duplicates → ${merged.length} unique stops`);

  // Enforce capacity: drop non-manual stops from the lowest-priority category, farthest from center first.
  let final = merged;
  if (merged.length > MAX_STOPS) {
    const rank = (s: MergedStop) => [
      s.source === "manual" ? 0 : 1,
      CATEGORY_PRIORITY.indexOf(s.category),
      haversineM(CENTER, [s.lon, s.lat]),
    ];
    final = [...merged]
      .sort((a, b) => {
        const ra = rank(a), rb = rank(b);
        return ra[0] - rb[0] || ra[1] - rb[1] || ra[2] - rb[2];
      })
      .slice(0, MAX_STOPS);
    console.log(`Over capacity: dropped ${merged.length - MAX_STOPS} stops (cap ${MAX_STOPS})`);
  }

  const features = final.map((s) => ({
    type: "Feature" as const,
    id: s.id,
    properties: {
      id: s.id,
      category: s.category,
      name: s.name,
      source: s.source,
      sources: s.sources,
      ...(s.notes ? { notes: s.notes } : {}),
    },
    geometry: { type: "Point" as const, coordinates: [round6(s.lon), round6(s.lat)] },
  }));

  await writeFile(
    OUT_FILE,
    JSON.stringify(
      {
        type: "FeatureCollection",
        attribution: "© OpenStreetMap contributors (ODbL); © Overture Maps Foundation (CDLA-Permissive-2.0)",
        generated: new Date().toISOString(),
        maxStops: MAX_STOPS,
        features,
      },
      null,
      1,
    ) + "\n",
  );
  console.log(`Wrote ${features.length}/${MAX_STOPS} stops to ${OUT_FILE.pathname}`);
  logCounts(final);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
