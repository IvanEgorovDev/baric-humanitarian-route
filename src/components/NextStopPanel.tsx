import { useEffect, useRef, useState } from "react";
import type { Car } from "../data/cars";
import type { CarRoute, RouteStop, RoutesData } from "../data/routes";
import { STOP_CATEGORY_META } from "../data/stopCategories";
import type { GeoPosition } from "../hooks/useGeolocation";
import { formatDistance, haversineM } from "../lib/geo";
import { navigateUrl } from "../lib/googleMaps";
import "./NextStopPanel.css";

/** Within this distance of the next stop we show "You're here". */
const ARRIVED_M = 60;

interface Props {
  car: Car;
  route: CarRoute | null;
  depot: RoutesData["depot"] | null;
  done: Set<string>;
  position: GeoPosition | null;
  onSetDone: (id: string, done: boolean) => void;
  /** User tapped a stop: show it (stops follow mode). */
  onFocusStop: (stop: { lon: number; lat: number }) => void;
  /** A stop was marked done; `next` is the new next stop (map may pan unless following). */
  onAdvance: (next: { lon: number; lat: number }) => void;
  onReset: () => void;
}

export default function NextStopPanel({
  car,
  route,
  depot,
  done,
  position,
  onSetDone,
  onFocusStop,
  onAdvance,
  onReset,
}: Props) {
  const [expanded, setExpanded] = useState(false);
  const [lastDone, setLastDone] = useState<string | null>(null);
  const listRef = useRef<HTMLOListElement>(null);

  const stops = route?.stops ?? [];
  const nextIndex = stops.findIndex((s) => !done.has(s.id));
  const next: RouteStop | undefined = stops[nextIndex];
  const doneCount = stops.filter((s) => done.has(s.id)).length;

  const distanceM = next && position ? haversineM([position.lon, position.lat], [next.lon, next.lat]) : null;
  const arrived = distanceM !== null && distanceM <= Math.max(ARRIVED_M, position?.accuracy ?? 0);

  // When the list opens, bring the next stop into view.
  useEffect(() => {
    if (!expanded || nextIndex < 0) return;
    listRef.current?.children[nextIndex]?.scrollIntoView({ block: "center" });
  }, [expanded, nextIndex]);

  if (!route || !depot) return <div className="next-stop next-stop--loading">Loading route…</div>;

  const markDone = (s: RouteStop) => {
    onSetDone(s.id, true);
    setLastDone(s.id);
    const after = stops.slice(stops.indexOf(s) + 1).find((x) => !done.has(x.id) && x.id !== s.id);
    if (after) onAdvance(after);
  };

  return (
    <section className={`next-stop${expanded ? " next-stop--expanded" : ""}`} aria-label="Next stop">
      {next ? (
        <div className={`next-stop-card${arrived ? " next-stop-card--arrived" : ""}`}>
          <button
            type="button"
            className="next-stop-num"
            style={{ background: STOP_CATEGORY_META[next.category].color, boxShadow: `0 0 0 3px ${car.color}` }}
            onClick={() => onFocusStop(next)}
            aria-label={`Show stop ${nextIndex + 1} on map`}
          >
            {nextIndex + 1}
          </button>
          <div className="next-stop-info">
            <span className="next-stop-label">{arrived ? "You're here" : "Next stop"}</span>
            <strong className="next-stop-name">{next.name ?? STOP_CATEGORY_META[next.category].label}</strong>
            <span className="next-stop-meta">
              {STOP_CATEGORY_META[next.category].label}
              {distanceM !== null && ` · ${formatDistance(distanceM)} away`}
            </span>
          </div>
          <div className="next-stop-actions">
            <a className="next-stop-btn" href={navigateUrl(next.lat, next.lon)} target="_blank" rel="noopener noreferrer">
              Navigate
            </a>
            <button type="button" className="next-stop-btn next-stop-btn--done" onClick={() => markDone(next)}>
              Done ✓
            </button>
          </div>
        </div>
      ) : (
        <div className="next-stop-card next-stop-card--finished">
          <div className="next-stop-info">
            <strong className="next-stop-name">All {stops.length} stops done 🎉</strong>
            <span className="next-stop-meta">Head back to start / finish</span>
          </div>
          <div className="next-stop-actions">
            <a className="next-stop-btn" href={navigateUrl(depot.lat, depot.lon)} target="_blank" rel="noopener noreferrer">
              Navigate
            </a>
          </div>
        </div>
      )}

      <div className="next-stop-bar">
        <div className="next-stop-progress" aria-label={`${doneCount} of ${stops.length} stops done`}>
          <div className="next-stop-progress-fill" style={{ width: `${(doneCount / stops.length) * 100}%`, background: car.color }} />
        </div>
        <span className="next-stop-count">
          {doneCount} / {stops.length}
        </span>
        {lastDone && done.has(lastDone) && (
          <button
            type="button"
            className="next-stop-link"
            onClick={() => {
              onSetDone(lastDone, false);
              setLastDone(null);
            }}
          >
            Undo
          </button>
        )}
        <button type="button" className="next-stop-link" onClick={() => setExpanded((e) => !e)} aria-expanded={expanded}>
          {expanded ? "Hide list ▾" : "All stops ▴"}
        </button>
      </div>

      {expanded && (
        <>
          <ol className="next-stop-list" ref={listRef}>
            {stops.map((s, i) => {
              const isDone = done.has(s.id);
              return (
                <li key={s.id} className={`${isDone ? "is-done" : ""}${i === nextIndex ? " is-next" : ""}`}>
                  <button type="button" className="next-stop-row" onClick={() => onFocusStop(s)}>
                    <span
                      className="next-stop-row-num"
                      style={{ background: isDone ? "#9ca3af" : STOP_CATEGORY_META[s.category].color }}
                    >
                      {i + 1}
                    </span>
                    <span className="next-stop-row-text">
                      <span>{s.name ?? STOP_CATEGORY_META[s.category].label}</span>
                      <small>{STOP_CATEGORY_META[s.category].label}</small>
                    </span>
                  </button>
                  <label className="next-stop-row-check">
                    <input
                      type="checkbox"
                      checked={isDone}
                      onChange={(e) => onSetDone(s.id, e.target.checked)}
                      aria-label={`Stop ${i + 1} done`}
                    />
                  </label>
                </li>
              );
            })}
          </ol>
          {doneCount > 0 && (
            <button
              type="button"
              className="next-stop-reset"
              onClick={() => {
                if (window.confirm("Reset progress for this car? All stops will be marked as not done.")) onReset();
              }}
            >
              Reset progress
            </button>
          )}
        </>
      )}
    </section>
  );
}
