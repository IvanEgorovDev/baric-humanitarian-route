import { useEffect, useRef, useState } from "react";
import Map from "ol/Map";
import View from "ol/View";
import TileLayer from "ol/layer/Tile";
import type VectorLayer from "ol/layer/Vector";
import OSM from "ol/source/OSM";
import { fromLonLat } from "ol/proj";
import "ol/ol.css";
import { BARIC_CENTER_LONLAT, DEFAULT_ZOOM } from "../map/config";
import { createRoadsLayer } from "../map/roadsLayer";
import { createRoutesLayer } from "../map/routesLayer";
import { countByCategory, createStopsLayer } from "../map/stopsLayer";
import { STOP_CATEGORIES, type StopCategory } from "../data/stopCategories";
import { otherCarId, type CarId } from "../data/cars";
import { fetchRoutes, type RoutesData } from "../data/routes";
import StopLegend from "./StopLegend";
import CarPanel from "./CarPanel";
import "./MapView.css";

interface Props {
  car: CarId;
  onSwitchCar: () => void;
}

export default function MapView({ car, onSwitchCar }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const tileLayerRef = useRef<TileLayer | null>(null);
  const dataLayersRef = useRef<VectorLayer[]>([]);

  // Online tiles are off by default to save mobile data; local roads are always shown.
  const [showTiles, setShowTiles] = useState(false);
  const [showOther, setShowOther] = useState(false);
  const [visibleCats, setVisibleCats] = useState<Set<StopCategory>>(() => new Set(STOP_CATEGORIES));
  const [data, setData] = useState<RoutesData | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Layer style functions read these refs, so they always see the latest UI state.
  const showOtherRef = useRef(showOther);
  const visibleCatsRef = useRef(visibleCats);

  useEffect(() => {
    if (!containerRef.current) return;

    const tileLayer = new TileLayer({ source: new OSM(), visible: false });
    tileLayerRef.current = tileLayer;

    const map = new Map({
      target: containerRef.current,
      layers: [tileLayer, createRoadsLayer()],
      view: new View({ center: fromLonLat(BARIC_CENTER_LONLAT), zoom: DEFAULT_ZOOM }),
    });

    let cancelled = false;
    fetchRoutes()
      .then((routes) => {
        if (cancelled) return;
        const isCarVisible = (c: CarId) => c === car || (c === otherCarId(car) && showOtherRef.current);
        const routesLayer = createRoutesLayer(routes, { mine: car, isCarVisible });
        const stopsLayer = createStopsLayer(routes, {
          mine: car,
          isCarVisible,
          isCategoryVisible: (cat) => visibleCatsRef.current.has(cat),
        });
        map.addLayer(routesLayer);
        map.addLayer(stopsLayer);
        dataLayersRef.current = [routesLayer, stopsLayer];

        // Frame this car's route.
        const mine = routesLayer
          .getSource()
          ?.getFeatures()
          .find((f) => f.get("kind") === "route" && f.get("car") === car);
        const extent = mine?.getGeometry()?.getExtent();
        if (extent) map.getView().fit(extent, { padding: [140, 24, 160, 24], maxZoom: 15 });

        setData(routes);
      })
      .catch((err: unknown) => {
        console.error("Failed to load routes", err);
        if (!cancelled) setError("Couldn't load routes.json — run `npm run routes`.");
      });

    return () => {
      cancelled = true;
      map.setTarget(undefined);
      tileLayerRef.current = null;
      dataLayersRef.current = [];
    };
  }, [car]);

  useEffect(() => {
    tileLayerRef.current?.setVisible(showTiles);
  }, [showTiles]);

  useEffect(() => {
    showOtherRef.current = showOther;
    visibleCatsRef.current = visibleCats;
    for (const layer of dataLayersRef.current) layer.changed();
  }, [showOther, visibleCats]);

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
      <CarPanel
        car={car}
        routes={data?.cars ?? null}
        showOther={showOther}
        onToggleOther={setShowOther}
        onSwitchCar={onSwitchCar}
      />
      <label className="map-tiles-toggle">
        <input type="checkbox" checked={showTiles} onChange={(e) => setShowTiles(e.target.checked)} />
        Map tiles
      </label>
      <StopLegend counts={data ? countByCategory(data, car) : null} visible={visibleCats} onToggle={toggleCat} />
      {error && <div className="map-error">{error}</div>}
    </>
  );
}
