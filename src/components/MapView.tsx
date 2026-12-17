import { useCallback, useEffect, useRef, useState } from "react";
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
import { countByCategory, createStopsLayer, type StopState } from "../map/stopsLayer";
import { createPositionLayer } from "../map/positionLayer";
import { STOP_CATEGORIES, type StopCategory } from "../data/stopCategories";
import { carById, otherCarId, type CarId } from "../data/cars";
import { fetchRoutes, type RoutesData } from "../data/routes";
import { useGeolocation } from "../hooks/useGeolocation";
import { useProgress } from "../hooks/useProgress";
import StopLegend from "./StopLegend";
import CarPanel from "./CarPanel";
import MapControls from "./MapControls";
import NextStopPanel from "./NextStopPanel";
import "./MapView.css";

interface Props {
  car: CarId;
  onSwitchCar: () => void;
}

/** Zoom used when centering on the driver or a stop. */
const FOCUS_ZOOM = 16;

export default function MapView({ car, onSwitchCar }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Map | null>(null);
  const tileLayerRef = useRef<TileLayer | null>(null);
  const dataLayersRef = useRef<VectorLayer[]>([]);
  const positionLayerRef = useRef<ReturnType<typeof createPositionLayer> | null>(null);

  // Online tiles are off by default to save mobile data; local roads are always shown.
  const [showTiles, setShowTiles] = useState(false);
  const [showOther, setShowOther] = useState(false);
  const [visibleCats, setVisibleCats] = useState<Set<StopCategory>>(() => new Set(STOP_CATEGORIES));
  const [data, setData] = useState<RoutesData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [following, setFollowing] = useState(false);

  const { position, status: geoStatus } = useGeolocation();
  const { done, setStopDone, reset } = useProgress(car);

  const myRoute = data?.cars.find((r) => r.id === car) ?? null;
  const nextStopId = myRoute?.stops.find((s) => !done.has(s.id))?.id ?? null;

  // Layer style functions read these refs, so they always see the latest UI state.
  const showOtherRef = useRef(showOther);
  const visibleCatsRef = useRef(visibleCats);
  const doneRef = useRef(done);
  const nextStopIdRef = useRef(nextStopId);
  const followingRef = useRef(following);

  // ---- map + data layers (once per car)
  useEffect(() => {
    if (!containerRef.current) return;

    const tileLayer = new TileLayer({ source: new OSM(), visible: false });
    tileLayerRef.current = tileLayer;
    const positionLayer = createPositionLayer();
    positionLayerRef.current = positionLayer;

    const map = new Map({
      target: containerRef.current,
      layers: [tileLayer, createRoadsLayer(), positionLayer.layer],
      view: new View({ center: fromLonLat(BARIC_CENTER_LONLAT), zoom: DEFAULT_ZOOM }),
    });
    mapRef.current = map;

    // Panning by hand stops follow mode.
    const stopFollow = () => setFollowing(false);
    map.on("pointerdrag", stopFollow);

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
          stopState: (id): StopState =>
            id === nextStopIdRef.current ? "next" : doneRef.current.has(id) ? "done" : "todo",
          ringColor: carById(car).color,
        });
        map.addLayer(routesLayer);
        map.addLayer(stopsLayer);
        dataLayersRef.current = [routesLayer, stopsLayer];

        // Frame this car's route (unless already following the driver).
        const mine = routesLayer
          .getSource()
          ?.getFeatures()
          .find((f) => f.get("kind") === "route" && f.get("car") === car);
        const extent = mine?.getGeometry()?.getExtent();
        const h = containerRef.current?.clientHeight ?? 600;
        if (extent && !followingRef.current) {
          map.getView().fit(extent, { padding: [Math.min(150, h * 0.3), 24, 24, 24], maxZoom: 15 });
        }

        setData(routes);
      })
      .catch((err: unknown) => {
        console.error("Failed to load routes", err);
        if (!cancelled) setError("Couldn't load routes.json — run `npm run routes`.");
      });

    return () => {
      cancelled = true;
      map.un("pointerdrag", stopFollow);
      map.setTarget(undefined);
      mapRef.current = null;
      tileLayerRef.current = null;
      positionLayerRef.current = null;
      dataLayersRef.current = [];
    };
  }, [car]);

  useEffect(() => {
    tileLayerRef.current?.setVisible(showTiles);
  }, [showTiles]);

  // ---- restyle when visibility or progress changes
  useEffect(() => {
    showOtherRef.current = showOther;
    visibleCatsRef.current = visibleCats;
    doneRef.current = done;
    nextStopIdRef.current = nextStopId;
    for (const layer of dataLayersRef.current) layer.changed();
  }, [showOther, visibleCats, done, nextStopId]);

  // ---- live position + follow mode
  useEffect(() => {
    followingRef.current = following;
    positionLayerRef.current?.update(position);
    const view = mapRef.current?.getView();
    if (following && position && view) {
      view.animate({
        center: fromLonLat([position.lon, position.lat]),
        zoom: Math.max(view.getZoom() ?? FOCUS_ZOOM, 15),
        duration: 400,
      });
    }
  }, [position, following]);

  const onLocate = () => setFollowing((f) => !f || !position);

  const focusStop = useCallback((stop: { lon: number; lat: number }) => {
    setFollowing(false);
    const view = mapRef.current?.getView();
    view?.animate({
      center: fromLonLat([stop.lon, stop.lat]),
      zoom: Math.max(view.getZoom() ?? FOCUS_ZOOM, FOCUS_ZOOM),
      duration: 400,
    });
  }, []);

  /** After "Done": pan to the new next stop, but leave the map alone while following the car. */
  const advanceTo = useCallback((stop: { lon: number; lat: number }) => {
    if (followingRef.current) return;
    mapRef.current?.getView().animate({ center: fromLonLat([stop.lon, stop.lat]), duration: 400 });
  }, []);

  const toggleCat = (cat: StopCategory) =>
    setVisibleCats((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) next.delete(cat);
      else next.add(cat);
      return next;
    });

  return (
    <>
      <div className="map-area">
        <div ref={containerRef} className="map-view" />
        <CarPanel car={car} data={data} showOther={showOther} onToggleOther={setShowOther} onSwitchCar={onSwitchCar} />
        <MapControls
          geoStatus={geoStatus}
          following={following}
          onLocate={onLocate}
          layers={
            <>
              <StopLegend
                counts={data ? countByCategory(data, car) : null}
                visible={visibleCats}
                onToggle={toggleCat}
              />
              <label className="map-tiles-toggle">
                <input type="checkbox" checked={showTiles} onChange={(e) => setShowTiles(e.target.checked)} />
                Online map tiles
              </label>
            </>
          }
        />
        {error && <div className="map-error">{error}</div>}
      </div>
      <NextStopPanel
        car={carById(car)}
        route={myRoute}
        depot={data?.depot ?? null}
        done={done}
        position={position}
        onSetDone={setStopDone}
        onFocusStop={focusStop}
        onAdvance={advanceTo}
        onReset={reset}
      />
    </>
  );
}
