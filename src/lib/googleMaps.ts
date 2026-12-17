import type { CarRoute, RoutesData } from "../data/routes";

/**
 * Google Maps URLs allow up to 9 waypoints + 1 destination per link in the app / desktop
 * (only 3 waypoints in mobile *browsers*). https://developers.google.com/maps/documentation/urls/get-started
 */
export const STOPS_PER_LINK = 10;

export interface MapsLink {
  /** 1-based stop numbers covered by this link. */
  from: number;
  to: number;
  /** Last link also drives back to the depot. */
  endsAtDepot: boolean;
  url: string;
}

const coord = (lat: number, lon: number) => `${lat.toFixed(6)},${lon.toFixed(6)}`;

/**
 * Splits a car's route into consecutive Google Maps directions links.
 * No origin is set, so Google Maps starts from the phone's current location.
 */
export function googleMapsLinks(route: CarRoute, depot: RoutesData["depot"]): MapsLink[] {
  const points = [
    ...route.stops.map((s, i) => ({ n: i + 1, c: coord(s.lat, s.lon) })),
    { n: 0, c: coord(depot.lat, depot.lon) }, // back to start/finish
  ];
  const links: MapsLink[] = [];
  for (let i = 0; i < points.length; i += STOPS_PER_LINK) {
    const chunk = points.slice(i, i + STOPS_PER_LINK);
    const dest = chunk[chunk.length - 1];
    const waypoints = chunk.slice(0, -1);
    const params = new URLSearchParams({ api: "1", destination: dest.c, travelmode: "driving" });
    if (waypoints.length) params.set("waypoints", waypoints.map((p) => p.c).join("|"));
    const stopNums = chunk.filter((p) => p.n > 0).map((p) => p.n);
    links.push({
      from: stopNums[0] ?? route.stops.length,
      to: stopNums[stopNums.length - 1] ?? route.stops.length,
      endsAtDepot: dest.n === 0,
      url: `https://www.google.com/maps/dir/?${params}`,
    });
  }
  return links;
}

/** Turn-by-turn directions from the current location to one point. */
export function navigateUrl(lat: number, lon: number) {
  const params = new URLSearchParams({ api: "1", destination: coord(lat, lon), travelmode: "driving" });
  return `https://www.google.com/maps/dir/?${params}`;
}
