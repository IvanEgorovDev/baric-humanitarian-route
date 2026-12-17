import VectorLayer from "ol/layer/Vector";
import VectorSource from "ol/source/Vector";
import GeoJSON from "ol/format/GeoJSON";
import { Stroke, Style, Text, Fill } from "ol/style";
import type { FeatureLike } from "ol/Feature";

/** Local OSM roads extract, produced by `npm run fetch-roads`. */
const ROADS_URL = `${import.meta.env.BASE_URL}data/roads.geojson`;

type RoadClass = "major" | "medium" | "minor";

const ROAD_CLASS: Record<string, RoadClass> = {
  motorway: "major", motorway_link: "major", trunk: "major", trunk_link: "major",
  primary: "major", primary_link: "major",
  secondary: "medium", secondary_link: "medium", tertiary: "medium", tertiary_link: "medium",
};

const STROKE: Record<RoadClass, { color: string; width: number }> = {
  major: { color: "#e8a33d", width: 5 },
  medium: { color: "#f3d27a", width: 4 },
  minor: { color: "#9aa3ad", width: 2.5 },
};

// Cache line styles; only labels need per-feature styles.
const lineStyles = Object.fromEntries(
  Object.entries(STROKE).map(([cls, s]) => [cls, new Style({ stroke: new Stroke(s), zIndex: cls === "major" ? 3 : cls === "medium" ? 2 : 1 })]),
) as Record<RoadClass, Style>;

const LABEL_MAX_RESOLUTION = 5; // ~zoom 15 and closer

function roadStyle(feature: FeatureLike, resolution: number): Style[] {
  const cls = ROAD_CLASS[feature.get("highway") as string] ?? "minor";
  const styles = [lineStyles[cls]];

  const name = (feature.get("name") as string | null) ?? (feature.get("ref") as string | null);
  if (name && resolution < LABEL_MAX_RESOLUTION) {
    styles.push(
      new Style({
        text: new Text({
          text: name,
          placement: "line",
          font: "12px system-ui, sans-serif",
          fill: new Fill({ color: "#2b2f33" }),
          stroke: new Stroke({ color: "#ffffff", width: 3 }),
        }),
      }),
    );
  }
  return styles;
}

export function createRoadsLayer() {
  return new VectorLayer({
    source: new VectorSource({
      url: ROADS_URL,
      format: new GeoJSON(), // reads EPSG:4326 and reprojects to the view's EPSG:3857
      attributions: "© OpenStreetMap contributors",
    }),
    style: roadStyle,
    declutter: true,
  });
}
