import VectorLayer from "ol/layer/Vector";
import VectorSource from "ol/source/Vector";
import GeoJSON from "ol/format/GeoJSON";
import { Circle, Fill, Stroke, Style, Text } from "ol/style";
import type Feature from "ol/Feature";
import type { FeatureLike } from "ol/Feature";
import type { Point } from "ol/geom";
import { STOP_CATEGORIES, STOP_CATEGORY_META, type StopCategory } from "../data/stopCategories";

/** Candidate stops, produced by `npm run fetch-stops`. */
const STOPS_URL = `${import.meta.env.BASE_URL}data/stops.geojson`;

const LABEL_MAX_RESOLUTION = 5; // ~zoom 15 and closer

const markerStyles = Object.fromEntries(
  STOP_CATEGORIES.map((cat) => [
    cat,
    new Style({
      image: new Circle({
        radius: 6,
        fill: new Fill({ color: STOP_CATEGORY_META[cat].color }),
        stroke: new Stroke({ color: "#ffffff", width: 2 }),
      }),
    }),
  ]),
) as Record<StopCategory, Style>;

export type StopsLayer = VectorLayer<VectorSource<Feature<Point>>>;

export function createStopsLayer(isVisible: (cat: StopCategory) => boolean): StopsLayer {
  const style = (feature: FeatureLike, resolution: number) => {
    const cat = feature.get("category") as StopCategory;
    if (!isVisible(cat)) return undefined;
    const name = feature.get("name") as string | null;
    if (!name || resolution >= LABEL_MAX_RESOLUTION) return markerStyles[cat];
    return [
      markerStyles[cat],
      new Style({
        text: new Text({
          text: name,
          offsetY: -14,
          font: "600 12px system-ui, sans-serif",
          fill: new Fill({ color: "#1d2125" }),
          stroke: new Stroke({ color: "#ffffff", width: 3 }),
        }),
      }),
    ];
  };

  return new VectorLayer({
    source: new VectorSource<Feature<Point>>({
      url: STOPS_URL,
      format: new GeoJSON(),
      attributions: ["© OpenStreetMap contributors", "© Overture Maps Foundation"],
    }),
    style,
    declutter: true,
    zIndex: 10,
  });
}

export function countByCategory(layer: StopsLayer): Record<StopCategory, number> {
  const counts = Object.fromEntries(STOP_CATEGORIES.map((c) => [c, 0])) as Record<StopCategory, number>;
  for (const f of layer.getSource()?.getFeatures() ?? []) {
    const cat = f.get("category") as StopCategory;
    if (cat in counts) counts[cat]++;
  }
  return counts;
}
