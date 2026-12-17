import { useState, type ReactNode } from "react";
import type { GeoStatus } from "../hooks/useGeolocation";
import "./MapControls.css";

interface Props {
  geoStatus: GeoStatus;
  following: boolean;
  onLocate: () => void;
  /** Content of the layers popover (stop legend, tiles toggle). */
  layers: ReactNode;
}

const GEO_HINT: Partial<Record<GeoStatus, string>> = {
  denied: "Location permission denied — allow it in browser settings",
  unavailable: "Location not available on this device",
  error: "Can't get your location yet",
};

export default function MapControls({ geoStatus, following, onLocate, layers }: Props) {
  const [layersOpen, setLayersOpen] = useState(false);
  const hint = GEO_HINT[geoStatus];

  return (
    <div className="map-controls">
      {layersOpen && <div className="map-controls-popover">{layers}</div>}
      {hint && <div className="map-controls-hint">{hint}</div>}
      <button
        type="button"
        className={`map-controls-btn${layersOpen ? " is-active" : ""}`}
        onClick={() => setLayersOpen((o) => !o)}
        aria-label="Layers"
        aria-expanded={layersOpen}
        title="Layers"
      >
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          <path d="M12 3 2 8.5l10 5.5 10-5.5L12 3Z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
          <path d="m2 13.5 10 5.5 10-5.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
        </svg>
      </button>
      <button
        type="button"
        className={`map-controls-btn${following ? " is-active" : ""}`}
        onClick={onLocate}
        disabled={geoStatus === "unavailable" || geoStatus === "denied"}
        aria-label={following ? "Following your position" : "Show my position"}
        aria-pressed={following}
        title={following ? "Following your position" : "Show my position"}
      >
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          <circle cx="12" cy="12" r="4" fill={following ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" />
          <path d="M12 2v3M12 19v3M2 12h3M19 12h3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <circle cx="12" cy="12" r="7.5" fill="none" stroke="currentColor" strokeWidth="2" />
        </svg>
      </button>
    </div>
  );
}
