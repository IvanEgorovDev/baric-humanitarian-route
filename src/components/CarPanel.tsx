import { useState } from "react";
import { carById, otherCarId, type CarId } from "../data/cars";
import { formatDuration, type CarRoute, type RoutesData } from "../data/routes";
import GoogleMapsLinks from "./GoogleMapsLinks";
import CarBadge from "./CarBadge";
import "./CarPanel.css";

interface Props {
  car: CarId;
  data: RoutesData | null;
  showOther: boolean;
  onToggleOther: (show: boolean) => void;
  onSwitchCar: () => void;
}

/** Phones start with the panel collapsed to one line, like the layers popover. */
const startExpanded = () =>
  typeof window === "undefined" ||
  !window.matchMedia("(max-width: 600px)").matches;

const summary = (r: CarRoute | undefined) =>
  r
    ? `${r.stopCount} stops · ${(r.distanceM / 1000).toFixed(0)} km · ${formatDuration(r.totalS)}`
    : "…";

export default function CarPanel({
  car,
  data,
  showOther,
  onToggleOther,
  onSwitchCar,
}: Props) {
  const [expanded, setExpanded] = useState(startExpanded);
  const [mapsOpen, setMapsOpen] = useState(false);
  const routes = data?.cars;
  const me = carById(car);
  const other = carById(otherCarId(car));
  const myRoute = routes?.find((r) => r.id === me.id);
  const otherRoute = routes?.find((r) => r.id === other.id);

  return (
    <section
      className={`car-panel${expanded ? "" : " car-panel--collapsed"}`}
      aria-label="Your route"
    >
      <button
        type="button"
        className="car-panel-head"
        onClick={() => setExpanded((e) => !e)}
        aria-expanded={expanded}
        aria-controls="car-panel-body"
      >
        <CarBadge car={me} size={expanded ? 40 : 30} />
        <span className="car-panel-me">
          <strong>{me.brand}</strong>
          <span className="car-panel-stats">
            <span className="car-panel-line" style={{ background: me.color }} />
            {summary(myRoute)}
          </span>
        </span>
        <svg
          className="car-panel-chevron"
          viewBox="0 0 24 24"
          width="20"
          height="20"
          aria-hidden="true"
        >
          <path
            d="m6 9 6 6 6-6"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {expanded && (
        <div id="car-panel-body" className="car-panel-body">
          <label className="car-panel-other">
            <input
              type="checkbox"
              checked={showOther}
              onChange={(e) => onToggleOther(e.target.checked)}
            />
            <span
              className="car-panel-line car-panel-line--faded"
              style={{ background: other.color }}
            />
            <span>
              Show {other.brand} route
              {showOther && (
                <span className="car-panel-stats car-panel-stats--sub">
                  {summary(otherRoute)}
                </span>
              )}
            </span>
          </label>

          {myRoute && data && !mapsOpen && (
            <button
              type="button"
              className="car-panel-gmaps"
              onClick={() => setMapsOpen(true)}
            >
              Open route in Google Maps
            </button>
          )}
          {myRoute && data && mapsOpen && (
            <GoogleMapsLinks
              route={myRoute}
              depot={data.depot}
              onClose={() => setMapsOpen(false)}
            />
          )}

          <div className="car-panel-foot">
            <span className="car-panel-depot">
              <span className="car-panel-depot-icon" /> Start / finish
            </span>
            <button
              type="button"
              className="car-panel-switch"
              onClick={onSwitchCar}
            >
              Switch car
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
