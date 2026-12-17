import VectorLayer from "ol/layer/Vector";
import VectorSource from "ol/source/Vector";
import Feature from "ol/Feature";
import { Point } from "ol/geom";
import { fromLonLat } from "ol/proj";
import { Circle, Fill, Stroke, Style, Text } from "ol/style";
import type { FeatureLike } from "ol/Feature";
import type { CarId } from "../data/cars";
import type { RoutesData } from "../data/routes";
import { STOP_CATEGORIES, STOP_CATEGORY_META, type StopCategory } from "../data/stopCategories";
import { withAlpha } from "./colors";

/** Closer than this (~zoom 14.5), own stop markers get bigger. */
const LARGE_MAX_RESOLUTION = 7;
/** Closer than this (~zoom 16), own stops also show their name. */
const NAME_MAX_RESOLUTION = 2.5;

const smallOther = Object.fromEntries(
  STOP_CATEGORIES.map((cat) => [
    cat,
    new Style({
      image: new Circle({
        radius: 4,
        fill: new Fill({ color: withAlpha(STOP_CATEGORY_META[cat].color, 0.5) }),
        stroke: new Stroke({ color: "rgba(255,255,255,0.7)", width: 1.5 }),
        declutterMode: "none",
      }),
      zIndex: 1,
    }),
  ]),
) as Record<StopCategory, Style>;

export type StopState = "todo" | "next" | "done";

const DONE_COLOR = "#9ca3af";

/**
 * Own stops: circle in the category colour with the visiting order inside.
 * Done stops turn grey and sink below; the next stop is larger with a ring in the route colour.
 * Circle = "obstacle" (always drawn, pushes road labels away); number = "none" (always drawn).
 */
const markerCache = new Map<string, Style[]>();
function numberedMarker(cat: StopCategory, seq: number, large: boolean, state: StopState, ringColor: string): Style[] {
  const key = `${cat}|${seq}|${large}|${state}|${ringColor}`;
  let styles = markerCache.get(key);
  if (!styles) {
    const threeDigits = seq >= 100;
    const next = state === "next";
    const radius = (large || next ? 12 : 9.5) + (threeDigits ? 1.5 : 0) + (next ? 2 : 0);
    // z: next on top, then open stops (earlier first), done stops at the bottom.
    const zIndex = next ? 30000 : state === "done" ? 1000 - seq : 20000 - seq;
    styles = [];
    if (next) {
      styles.push(
        new Style({
          image: new Circle({
            radius: radius + 5,
            fill: new Fill({ color: withAlpha(ringColor, 0.25) }),
            stroke: new Stroke({ color: ringColor, width: 3 }),
            declutterMode: "none",
          }),
          zIndex,
        }),
      );
    }
    styles.push(
      new Style({
        image: new Circle({
          radius,
          fill: new Fill({ color: state === "done" ? DONE_COLOR : STOP_CATEGORY_META[cat].color }),
          stroke: new Stroke({ color: "#ffffff", width: 2 }),
          declutterMode: "obstacle",
        }),
        text: new Text({
          text: state === "done" ? "✓" : String(seq),
          font: `bold ${large || next ? 12 : threeDigits ? 9 : 10}px system-ui, sans-serif`,
          fill: new Fill({ color: "#ffffff" }),
          stroke: new Stroke({ color: "rgba(0,0,0,0.25)", width: 2 }),
          declutterMode: "none",
        }),
        zIndex,
      }),
    );
    markerCache.set(key, styles);
  }
  return styles;
}

export interface StopVisibility {
  mine: CarId;
  isCarVisible: (car: CarId) => boolean;
  isCategoryVisible: (cat: StopCategory) => boolean;
  /** Progress state of one of my stops. */
  stopState: (id: string) => StopState;
  ringColor: string;
}

export function createStopsLayer(data: RoutesData, vis: StopVisibility) {
  const features = data.cars.flatMap((car) =>
    car.stops.map(
      (s, i) =>
        new Feature({
          id: s.id,
          car: car.id,
          seq: i + 1,
          category: s.category,
          name: s.name,
          geometry: new Point(fromLonLat([s.lon, s.lat])),
        }),
    ),
  );

  const style = (feature: FeatureLike, resolution: number) => {
    const car = feature.get("car") as CarId;
    const cat = feature.get("category") as StopCategory;
    if (!vis.isCarVisible(car) || !vis.isCategoryVisible(cat)) return undefined;
    if (car !== vis.mine) return smallOther[cat];

    const seq = feature.get("seq") as number;
    const state = vis.stopState(feature.get("id") as string);
    const marker = numberedMarker(cat, seq, resolution < LARGE_MAX_RESOLUTION, state, vis.ringColor);
    const name = feature.get("name") as string | null;
    if (!name || resolution >= NAME_MAX_RESOLUTION) return marker;
    return [
      ...marker,
      new Style({
        text: new Text({
          text: name,
          offsetY: 22,
          font: "600 12px system-ui, sans-serif",
          fill: new Fill({ color: "#1d2125" }),
          stroke: new Stroke({ color: "#ffffff", width: 3 }),
        }),
        zIndex: 10000 - seq,
      }),
    ];
  };

  return new VectorLayer({ source: new VectorSource({ features }), style, declutter: true, zIndex: 10 });
}

/** Stops per category for one car (for the legend). */
export function countByCategory(data: RoutesData, car: CarId): Record<StopCategory, number> {
  const counts = Object.fromEntries(STOP_CATEGORIES.map((c) => [c, 0])) as Record<StopCategory, number>;
  for (const s of data.cars.find((c) => c.id === car)?.stops ?? []) counts[s.category]++;
  return counts;
}
