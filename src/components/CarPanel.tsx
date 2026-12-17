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

const summary = (r: CarRoute | undefined) =>
  r ? `${r.stopCount} stops · ${(r.distanceM / 1000).toFixed(0)} km · ${formatDuration(r.totalS)}` : "…";

export default function CarPanel({ car, data, showOther, onToggleOther, onSwitchCar }: Props) {
  const [mapsOpen, setMapsOpen] = useState(false);
  const routes = data?.cars;
  const me = carById(car);
  const other = carById(otherCarId(car));
  const myRoute = routes?.find((r) => r.id === me.id);
  const otherRoute = routes?.find((r) => r.id === other.id);

  return (
    <section className="car-panel" aria-label="Your route">
      <div className="car-panel-head">
        <CarBadge car={me} size={40} />
        <div className="car-panel-me">
          <strong>{me.brand}</strong>
          <span className="car-panel-stats">
            <span className="car-panel-line" style={{ background: me.color }} />
            {summary(myRoute)}
          </span>
        </div>
      </div>

      <label className="car-panel-other">
        <input type="checkbox" checked={showOther} onChange={(e) => onToggleOther(e.target.checked)} />
        <span className="car-panel-line car-panel-line--faded" style={{ background: other.color }} />
        <span>
          Show {other.brand} route
          {showOther && <span className="car-panel-stats car-panel-stats--sub">{summary(otherRoute)}</span>}
        </span>
      </label>

      {myRoute && data && !mapsOpen && (
        <button type="button" className="car-panel-gmaps" onClick={() => setMapsOpen(true)}>
          Open route in Google Maps
        </button>
      )}
      {myRoute && data && mapsOpen && (
        <GoogleMapsLinks route={myRoute} depot={data.depot} onClose={() => setMapsOpen(false)} />
      )}

      <div className="car-panel-foot">
        <span className="car-panel-depot">
          <span className="car-panel-depot-icon" /> Start / finish
        </span>
        <button type="button" className="car-panel-switch" onClick={onSwitchCar}>
          Switch car
        </button>
      </div>
    </section>
  );
}
