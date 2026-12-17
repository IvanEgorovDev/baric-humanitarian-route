import { googleMapsLinks } from "../lib/googleMaps";
import type { CarRoute, RoutesData } from "../data/routes";
import "./GoogleMapsLinks.css";

interface Props {
  route: CarRoute;
  depot: RoutesData["depot"];
  onClose: () => void;
}

export default function GoogleMapsLinks({ route, depot, onClose }: Props) {
  const links = googleMapsLinks(route, depot);
  return (
    <div className="gm-links">
      <div className="gm-links-head">
        <strong>Open in Google Maps</strong>
        <button type="button" className="gm-links-close" onClick={onClose} aria-label="Close">
          ×
        </button>
      </div>
      <p className="gm-links-hint">
        Google Maps takes up to 10 stops per link. Open the part you're on — directions start from your current
        location.
      </p>
      <ol className="gm-links-list">
        {links.map((l) => (
          <li key={l.from}>
            <a href={l.url} target="_blank" rel="noopener noreferrer">
              <span>
                Stops {l.from}
                {l.to !== l.from ? `–${l.to}` : ""}
                {l.endsAtDepot ? " → finish" : ""}
              </span>
              <span aria-hidden="true">↗</span>
            </a>
          </li>
        ))}
      </ol>
    </div>
  );
}
