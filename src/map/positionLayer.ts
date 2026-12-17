import VectorLayer from "ol/layer/Vector";
import VectorSource from "ol/source/Vector";
import Feature from "ol/Feature";
import { Point } from "ol/geom";
import { circular } from "ol/geom/Polygon";
import { fromLonLat } from "ol/proj";
import { Circle, Fill, RegularShape, Stroke, Style } from "ol/style";
import type { GeoPosition } from "../hooks/useGeolocation";

const BLUE = "#1a73e8";

const accuracyStyle = new Style({
  fill: new Fill({ color: "rgba(26, 115, 232, 0.12)" }),
  stroke: new Stroke({ color: "rgba(26, 115, 232, 0.4)", width: 1 }),
});

const dotStyles = [
  new Style({ image: new Circle({ radius: 14, fill: new Fill({ color: "rgba(26, 115, 232, 0.18)" }) }), zIndex: 1 }),
  new Style({
    image: new Circle({ radius: 8, fill: new Fill({ color: BLUE }), stroke: new Stroke({ color: "#fff", width: 3 }) }),
    zIndex: 2,
  }),
];

const arrowStyle = (headingDeg: number) => [
  dotStyles[0],
  new Style({
    image: new RegularShape({
      points: 3,
      radius: 12,
      rotation: (headingDeg * Math.PI) / 180,
      fill: new Fill({ color: BLUE }),
      stroke: new Stroke({ color: "#fff", width: 3 }),
    }),
    zIndex: 2,
  }),
];

/** Shows the device position (dot, or arrow when moving) with its accuracy circle. */
export function createPositionLayer() {
  const accuracy = new Feature();
  accuracy.setStyle(accuracyStyle);
  const marker = new Feature();
  const source = new VectorSource();
  const layer = new VectorLayer({ source, zIndex: 30 });

  function update(pos: GeoPosition | null) {
    source.clear();
    if (!pos) return;
    accuracy.setGeometry(circular([pos.lon, pos.lat], Math.max(pos.accuracy, 5), 48).transform("EPSG:4326", "EPSG:3857"));
    marker.setGeometry(new Point(fromLonLat([pos.lon, pos.lat])));
    const moving = pos.heading !== null && (pos.speed ?? 0) > 1;
    marker.setStyle(moving ? arrowStyle(pos.heading!) : dotStyles);
    source.addFeatures([accuracy, marker]);
  }

  return { layer, update };
}
