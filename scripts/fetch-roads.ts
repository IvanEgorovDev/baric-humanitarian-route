/**
 * One-off fetch of OSM roads around Barič via the Overpass API.
 * Writes public/data/roads.geojson so the app can draw roads locally
 * instead of downloading map tiles.
 *
 * Run: npm run fetch-roads
 */
import { writeFile } from "node:fs/promises";

// south, west, north, east — Barič + surrounding villages (Obrenovac, Zabrežje,
// Mala Moštanica, Konatice, Umka, Sremčica edge). Adjust as the area is confirmed.
const BBOX = [44.58, 20.15, 44.71, 20.4] as const;

// Drivable roads only; footways, paths, service roads and tracks are excluded
// to keep the file small. Add "service" or "track" here if needed later.
const HIGHWAY_TYPES = [
  "motorway", "motorway_link", "trunk", "trunk_link",
  "primary", "primary_link", "secondary", "secondary_link",
  "tertiary", "tertiary_link", "unclassified", "residential", "living_street",
];

const OVERPASS_URL = "https://overpass-api.de/api/interpreter";
const OUT_FILE = new URL("../public/data/roads.geojson", import.meta.url);

interface OverpassWay {
  type: "way";
  id: number;
  tags?: Record<string, string>;
  geometry?: { lat: number; lon: number }[];
}

const round = (n: number) => Math.round(n * 1e6) / 1e6;

async function main() {
  const query = `
    [out:json][timeout:120];
    way["highway"~"^(${HIGHWAY_TYPES.join("|")})$"](${BBOX.join(",")});
    out tags geom;
  `;

  console.log("Querying Overpass…");
  const res = await fetch(OVERPASS_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": "baric-humanitarian-route/0.1",
    },
    body: new URLSearchParams({ data: query }),
  });
  if (!res.ok) throw new Error(`Overpass error ${res.status}: ${await res.text()}`);

  const { elements } = (await res.json()) as { elements: OverpassWay[] };

  const features = elements
    .filter((el) => el.type === "way" && el.geometry && el.geometry.length > 1)
    .map((way) => ({
      type: "Feature" as const,
      id: way.id,
      properties: {
        highway: way.tags?.highway ?? null,
        name: way.tags?.name ?? null,
        ref: way.tags?.ref ?? null,
        oneway: way.tags?.oneway === "yes",
      },
      geometry: {
        type: "LineString" as const,
        coordinates: way.geometry!.map((p) => [round(p.lon), round(p.lat)]),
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
