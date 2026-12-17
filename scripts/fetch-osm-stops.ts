/**
 * Fetches candidate stops (POIs) around Barič from OSM via Overpass
 * and writes data/sources/osm-stops.json.
 *
 * Run: npm run fetch-stops:osm
 */
import { BBOX, overpass, round6 } from "./overpass.ts";
import { DK_NAME, MZ_NAME, writeSource, type RawStop } from "./stops-common.ts";
import type { StopCategory } from "../src/data/stopCategories.ts";

interface OverpassElement {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

const bbox = BBOX.join(",");
const query = `
  [out:json][timeout:120];
  (
    nwr["shop"~"^(supermarket|convenience|general|grocery|greengrocer)$"](${bbox});
    node["highway"="bus_stop"](${bbox});
    node["public_transport"="platform"]["bus"="yes"](${bbox});
    nwr["name"~"${MZ_NAME.source}",i](${bbox});
    nwr["name"~"${DK_NAME.source}",i](${bbox});
    nwr["amenity"~"^(pharmacy|clinic|doctors|hospital)$"](${bbox});
    nwr["healthcare"~"^(pharmacy|clinic|doctor|hospital|centre)$"](${bbox});
    nwr["amenity"="place_of_worship"](${bbox});
  );
  out tags center;
`;

/** Order matters: most specific first. */
function categorize(t: Record<string, string>): StopCategory | null {
  // MZ admin boundaries share the MZ's name but aren't visitable buildings.
  if (t.boundary || t.type === "boundary") return null;
  // Bus stops first: many are named after a nearby MZ / Dom kulture ("МЗ Велика Моштаница").
  if (t.highway === "bus_stop" || (t.public_transport === "platform" && t.bus === "yes")) return "bus_stop";
  const name = t.name ?? "";
  if (MZ_NAME.test(name)) return "mesna_zajednica";
  if (DK_NAME.test(name)) return "dom_kulture";
  if (/^(pharmacy|clinic|doctors|hospital)$/.test(t.amenity ?? "") || t.healthcare) return "health";
  if (t.amenity === "place_of_worship") return "church";
  if (t.shop) return "grocery";
  return null;
}

async function main() {
  console.log("Querying Overpass…");
  const elements = await overpass<OverpassElement>(query);

  const stops: RawStop[] = [];
  for (const el of elements) {
    const t = el.tags ?? {};
    const category = categorize(t);
    const lat = el.lat ?? el.center?.lat;
    const lon = el.lon ?? el.center?.lon;
    if (!category || lat == null || lon == null) continue;
    stops.push({
      id: `osm/${el.type}/${el.id}`,
      source: "osm",
      category,
      name: t["name:sr-Latn"] ?? t.name ?? null,
      lon: round6(lon),
      lat: round6(lat),
    });
  }

  await writeSource("osm", stops);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
