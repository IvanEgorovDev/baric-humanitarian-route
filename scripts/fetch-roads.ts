/**
 * One-off fetch of OSM roads around Barič via the Overpass API.
 * Writes public/data/roads.geojson so the app can draw roads locally
 * instead of downloading map tiles.
 *
 * Run: npm run fetch-roads
 */
import { writeFile } from "node:fs/promises";
import { BBOX, overpass, round6 } from "./overpass.ts";

// Drivable roads only; footways, paths, service roads and tracks are excluded
// to keep the file small. Add "service" or "track" here if needed later.
const HIGHWAY_TYPES = [
  "motorway", "motorway_link", "trunk", "trunk_link",
  "primary", "primary_link", "secondary", "secondary_link",
  "tertiary", "tertiary_link", "unclassified", "residential", "living_street",
];

const OUT_FILE = new URL("../public/data/roads.geojson", import.meta.url);

interface OverpassWay {
  type: "way";
  id: number;
  tags?: Record<string, string>;
  geometry?: { lat: number; lon: number }[];
}

/** 1 = only along the geometry, -1 = only against it, 0 = both ways (incl. OSM implied oneways). */
function onewayDirection(t: Record<string, string>): 1 | -1 | 0 {
  if (t.oneway === "-1") return -1;
  if (t.oneway === "no") return 0;
  if (t.oneway === "yes" || t.oneway === "1") return 1;
  if (t.junction === "roundabout" || t.junction === "circular") return 1;
  if (t.highway === "motorway" || t.highway === "motorway_link") return 1;
  return 0;
}

async function main() {
  const query = `
    [out:json][timeout:120];
    way["highway"~"^(${HIGHWAY_TYPES.join("|")})$"](${BBOX.join(",")});
    out tags geom;
  `;

  console.log("Querying Overpass…");
  const elements = await overpass<OverpassWay>(query);

  const features = elements
    .filter((el) => el.type === "way" && el.geometry && el.geometry.length > 1)
    .map((way) => ({
      type: "Feature" as const,
      id: way.id,
      properties: {
        highway: way.tags?.highway ?? null,
        name: way.tags?.name ?? null,
        ref: way.tags?.ref ?? null,
        oneway: onewayDirection(way.tags ?? {}),
      },
      geometry: {
        type: "LineString" as const,
        coordinates: way.geometry!.map((p) => [round6(p.lon), round6(p.lat)]),
      },
    }));

  const geojson = {
    type: "FeatureCollection",
    // Required by the ODbL licence of OSM data.
    attribution: "© OpenStreetMap contributors, ODbL",
    bbox: [BBOX[1], BBOX[0], BBOX[3], BBOX[2]],
    generated: new Date().toISOString(),
    features,
  };

  await writeFile(OUT_FILE, JSON.stringify(geojson));
  console.log(`Wrote ${features.length} roads to ${OUT_FILE.pathname}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
