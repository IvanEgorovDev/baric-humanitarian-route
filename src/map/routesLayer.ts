import VectorLayer from "ol/layer/Vector";
import VectorSource from "ol/source/Vector";
import Feature from "ol/Feature";
import { LineString, Point } from "ol/geom";
import { fromLonLat } from "ol/proj";
import { Circle, Fill, RegularShape, Stroke, Style } from "ol/style";
import type { FeatureLike } from "ol/Feature";
import { CARS, type CarId } from "../data/cars";
import type { RoutesData } from "../data/routes";
import { withAlpha } from "./colors";

/** Own route: bold with white casing. Other car's route: thinner and faded. */
const routeStyles = Object.fromEntries(
  CARS.map((car) => [
    car.id,
    {
      mine: [
        new Style({ stroke: new Stroke({ color: "rgba(255,255,255,0.9)", width: 9 }), zIndex: 3 }),
        new Style({ stroke: new Stroke({ color: car.color, width: 5 }), zIndex: 4 }),
      ],
      other: [new Style({ stroke: new Stroke({ color: withAlpha(car.color, 0.55), width: 3.5 }), zIndex: 1 })],
    },
  ]),
) as Record<CarId, { mine: Style[]; other: Style[] }>;

const depotStyles = [
  new Style({
    image: new RegularShape({
      points: 4,
      radius: 12,
      fill: new Fill({ color: "#111827" }),
      stroke: new Stroke({ color: "#ffffff", width: 2.5 }),
    }),
    zIndex: 20,
  }),
  new Style({ image: new Circle({ radius: 3, fill: new Fill({ color: "#ffffff" }) }), zIndex: 21 }),
];

export interface RouteVisibility {
  mine: CarId;
  isCarVisible: (car: CarId) => boolean;
}

export function createRoutesLayer(data: RoutesData, vis: RouteVisibility) {
  const features: Feature[] = data.cars.map(
    (car) =>
      new Feature({
        kind: "route",
        car: car.id,
        geometry: new LineString(car.geometry.coordinates.map((c) => fromLonLat(c))),
      }),
  );
  features.push(
    new Feature({
      kind: "depot",
      name: data.depot.name,
      geometry: new Point(fromLonLat([data.depot.lon, data.depot.lat])),
    }),
  );

  const style = (feature: FeatureLike) => {
    if (feature.get("kind") === "depot") return depotStyles;
    const car = feature.get("car") as CarId;
    if (!vis.isCarVisible(car)) return undefined;
    return car === vis.mine ? routeStyles[car].mine : routeStyles[car].other;
  };

  return new VectorLayer({ source: new VectorSource({ features }), style, zIndex: 5 });
}
