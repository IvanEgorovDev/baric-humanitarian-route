/**
 * Fetches candidate stops from Overture Maps Places (latest release) for the
 * same bbox and writes data/sources/overture-stops.json.
 * Data: © Overture Maps Foundation, CDLA-Permissive-2.0 (some sources ODbL).
 *
 * Run: npm run fetch-stops:overture
 */
import { DuckDBInstance } from "@duckdb/node-api";
import { BBOX, round6 } from "./overpass.ts";
import { DK_NAME, MZ_NAME, writeSource, type RawStop } from "./stops-common.ts";
import type { StopCategory } from "../src/data/stopCategories.ts";

const STAC_CATALOG = "https://stac.overturemaps.org/catalog.json";

/** Drop low-confidence places (often stale or junk); name-matched MZ / Dom kulture are kept regardless. */
const MIN_CONFIDENCE = 0.4;

const HEALTH_BASIC = new Set([
  "pharmacy_and_drug_store", "hospital", "health_care", "primary_care_or_general_clinic",
]);
const HEALTH_TAXONOMY = new Set(["pharmacy", "doctors_office", "family_practice", "hospital", "health_care"]);
const GROCERY_TAXONOMY = new Set(["grocery_store", "convenience_store", "supermarket", "food_and_beverage_store"]);
const GROCERY_NAME = /market|trgovina|prodavnica|samoposluga/i;
/** Dentists are tagged as generic health care in Overture; they aren't useful pamphlet stops. */
const DENTAL_NAME = /stomatolo|zub|dent/i;

interface Row {
  id: string;
  name: string | null;
  basic_category: string | null;
  tax_primary: string | null;
  confidence: number | null;
  lon: number;
  lat: number;
}

/** Order matters: most specific first. */
function categorize(r: Row): StopCategory | null {
  const name = r.name ?? "";
  if (MZ_NAME.test(name)) return "mesna_zajednica";
  if (DK_NAME.test(name)) return "dom_kulture";
  if ((r.confidence ?? 0) < MIN_CONFIDENCE) return null;
  if (r.basic_category?.endsWith("place_of_worship")) return "church";
  const isHealth =
    (HEALTH_BASIC.has(r.basic_category ?? "") && r.tax_primary !== "drugstore") ||
    HEALTH_TAXONOMY.has(r.tax_primary ?? "");
  if (isHealth) return DENTAL_NAME.test(name) ? null : "health";
  if (GROCERY_TAXONOMY.has(r.tax_primary ?? "")) return "grocery";
  if (r.basic_category === "shopping" && GROCERY_NAME.test(name)) return "grocery";
  return null;
}

async function main() {
  const { latest } = (await (await fetch(STAC_CATALOG)).json()) as { latest: string };
  console.log(`Overture release ${latest}`);

  const instance = await DuckDBInstance.create(":memory:");
  const db = await instance.connect();
  await db.run("INSTALL httpfs; LOAD httpfs; INSTALL spatial; LOAD spatial; SET s3_region='us-west-2';");

  const [south, west, north, east] = BBOX;
  const path = `s3://overturemaps-us-west-2/release/${latest}/theme=places/type=place/*`;
  console.log("Querying Overture places (reads remote GeoParquet, ~1 min)…");
  const reader = await db.runAndReadAll(`
    SELECT id, names.primary AS name, basic_category, taxonomy.primary AS tax_primary,
           confidence, ST_X(geometry) AS lon, ST_Y(geometry) AS lat
    FROM read_parquet('${path}', hive_partitioning = 1)
    WHERE bbox.xmin BETWEEN ${west} AND ${east}
      AND bbox.ymin BETWEEN ${south} AND ${north}
      AND coalesce(operating_status, 'open') = 'open'
  `);
  const rows = reader.getRowObjectsJson() as unknown as Row[];
  db.closeSync();
  instance.closeSync();
  console.log(`  ${rows.length} places in bbox`);

  const stops: RawStop[] = [];
  for (const r of rows) {
    const category = categorize(r);
    if (!category) continue;
    stops.push({
      id: `overture/${r.id}`,
      source: "overture",
      category,
      name: r.name,
      lon: round6(r.lon),
      lat: round6(r.lat),
      confidence: r.confidence == null ? undefined : Math.round(r.confidence * 100) / 100,
    });
  }

  await writeSource("overture", stops);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
