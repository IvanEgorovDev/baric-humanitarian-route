import { useEffect, useState } from "react";

export interface GeoPosition {
  lon: number;
  lat: number;
  /** metres */
  accuracy: number;
  /** degrees clockwise from north, when moving */
  heading: number | null;
  /** m/s */
  speed: number | null;
  timestamp: number;
}

export type GeoStatus = "locating" | "ok" | "denied" | "unavailable" | "error";

/** Continuous GPS position via the Geolocation API (needs HTTPS or localhost). */
export function useGeolocation() {
  const supported = typeof navigator !== "undefined" && "geolocation" in navigator;
  const [position, setPosition] = useState<GeoPosition | null>(null);
  const [status, setStatus] = useState<GeoStatus>(supported ? "locating" : "unavailable");

  useEffect(() => {
    if (!supported) return;
    const id = navigator.geolocation.watchPosition(
      (p) => {
        setPosition({
          lon: p.coords.longitude,
          lat: p.coords.latitude,
          accuracy: p.coords.accuracy,
          heading: Number.isFinite(p.coords.heading) ? p.coords.heading : null,
          speed: Number.isFinite(p.coords.speed) ? p.coords.speed : null,
          timestamp: p.timestamp,
        });
        setStatus("ok");
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) setStatus("denied");
        // Timeouts happen (tunnels, indoors); keep the last fix and keep watching.
        else setStatus((s) => (s === "ok" ? s : "error"));
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [supported]);

  return { position, status };
}
