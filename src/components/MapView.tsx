import { useEffect, useRef, useState } from "react";
import Map from "ol/Map";
import View from "ol/View";
import TileLayer from "ol/layer/Tile";
import OSM from "ol/source/OSM";
import { fromLonLat } from "ol/proj";
import "ol/ol.css";
import { BARIC_CENTER_LONLAT, DEFAULT_ZOOM } from "../map/config";
import { createRoadsLayer } from "../map/roadsLayer";
import { countByCategory, createStopsLayer, type StopsLayer } from "../map/stopsLayer";
import { STOP_CATEGORIES, type StopCategory } from "../data/stopCategories";
import StopLegend from "./StopLegend";
import "./MapView.css";

export default function MapView() {
  const containerRef = useRef<HTMLDivElement>(null);
  const tileLayerRef = useRef<TileLayer | null>(null);
  const stopsLayerRef = useRef<StopsLayer | null>(null);
  // Online tiles are off by default to save mobile data; local roads are always shown.
  const [showTiles, setShowTiles] = useState(false);
  const [visibleCats, setVisibleCats] = useState<Set<StopCategory>>(() => new Set(STOP_CATEGORIES));
  const [counts, setCounts] = useState<Record<StopCategory, number> | null>(null);

  // The layer's style function reads this ref, so it always sees the latest selection.
  const visibleCatsRef = useRef(visibleCats);

  useEffect(() => {
    if (!containerRef.current) return;

    const tileLayer = new TileLayer({ source: new OSM(), visible: false });
    tileLayerRef.current = tileLayer;

    const stopsLayer = createStopsLayer((cat) => visibleCatsRef.current.has(cat));
    stopsLayerRef.current = stopsLayer;
    const onLoaded = () => setCounts(countByCategory(stopsLayer));
    stopsLayer.getSource()?.on("featuresloadend", onLoaded);

    const map = new Map({
      target: containerRef.current,
      layers: [tileLayer, createRoadsLayer(), stopsLayer],
      view: new View({
        center: fromLonLat(BARIC_CENTER_LONLAT),
        zoom: DEFAULT_ZOOM,
      }),
    });

    return () => {
      stopsLayer.getSource()?.un("featuresloadend", onLoaded);
      map.setTarget(undefined);
      tileLayerRef.current = null;
      stopsLayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    tileLayerRef.current?.setVisible(showTiles);
  }, [showTiles]);

  useEffect(() => {
    visibleCatsRef.current = visibleCats;
    stopsLayerRef.current?.changed();
  }, [visibleCats]);

  const toggleCat = (cat: StopCategory) =>
    setVisibleCats((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) next.delete(cat);
      else next.add(cat);
      return next;
    });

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
      <StopLegend counts={counts} visible={visibleCats} onToggle={toggleCat} />
    </>
  );
}
