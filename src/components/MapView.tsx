import { useEffect, useRef } from "react";
import Map from "ol/Map";
import View from "ol/View";
import TileLayer from "ol/layer/Tile";
import OSM from "ol/source/OSM";
import { fromLonLat } from "ol/proj";
import "ol/ol.css";
import { BARIC_CENTER_LONLAT, DEFAULT_ZOOM } from "../map/config";
import "./MapView.css";

export default function MapView() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const map = new Map({
      target: containerRef.current,
      layers: [new TileLayer({ source: new OSM() })],
      view: new View({
        center: fromLonLat(BARIC_CENTER_LONLAT),
        zoom: DEFAULT_ZOOM,
      }),
    });

    return () => map.setTarget(undefined);
  }, []);

  return <div ref={containerRef} className="map-view" />;
}
