import { useEffect, useRef, useState } from "react";
import Map from "ol/Map";
import View from "ol/View";
import TileLayer from "ol/layer/Tile";
import OSM from "ol/source/OSM";
import { fromLonLat } from "ol/proj";
import "ol/ol.css";
import { BARIC_CENTER_LONLAT, DEFAULT_ZOOM } from "../map/config";
import { createRoadsLayer } from "../map/roadsLayer";
import "./MapView.css";

export default function MapView() {
  const containerRef = useRef<HTMLDivElement>(null);
  const tileLayerRef = useRef<TileLayer | null>(null);
  // Online tiles are off by default to save mobile data; local roads are always shown.
  const [showTiles, setShowTiles] = useState(false);

  useEffect(() => {
    if (!containerRef.current) return;

    const tileLayer = new TileLayer({ source: new OSM(), visible: false });
    tileLayerRef.current = tileLayer;

    const map = new Map({
      target: containerRef.current,
      layers: [tileLayer, createRoadsLayer()],
      view: new View({
        center: fromLonLat(BARIC_CENTER_LONLAT),
        zoom: DEFAULT_ZOOM,
      }),
    });

    return () => {
      map.setTarget(undefined);
      tileLayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    tileLayerRef.current?.setVisible(showTiles);
  }, [showTiles]);

  return (
    <>
      <div ref={containerRef} className="map-view" />
      <label className="map-tiles-toggle">
        <input
          type="checkbox"
          checked={showTiles}
          onChange={(e) => setShowTiles(e.target.checked)}
        />
        Online map tiles
      </label>
    </>
  );
}
