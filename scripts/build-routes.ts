/**
 * Builds the two car routes and writes public/data/routes.json.
 *
 *   roads.geojson ─► road graph ─► drive-time matrix (Dijkstra, all local, no API)
 *   stops.geojson ─┘                     │
 *                                        ▼
 *                         2-vehicle min-max solver ─► per-car ordered stops + road geometry
 *
 * Run: npm run routes
 */
import { readFile, writeFile } from "node:fs/promises";
import { DEPOT } from "../src/data/depot.ts";
import type { StopCategory } from "../src/data/stopCategories.ts";
import { buildGraph, dijkstra, pathTo, snapToGraph } from "./routing/graph.ts";
import type { LonLat } from "./routing/geo.ts";
import { solve } from "./routing/solver.ts";
import { round6 } from "./overpass.ts";

const VEHICLES = 2;
/** Pamphlets per car = max stops per car (one pamphlet per stop). */
const CAPACITY = 300;

/** Time spent at a stop (park, walk over, leave pamphlet, return), seconds. */
const SERVICE_TIME_S: Record<StopCategory, number> = {
  bus_stop: 60,
  grocery: 120,
  health: 120,
  church: 120,
  mesna_zajednica: 180,
  dom_kulture: 180,
  aid_post: 300,
};

/** Warn when a stop is farther than this from the nearest drivable road in our data. */
const SNAP_WARN_M = 250;

const ROADS_FILE = new URL("../public/data/roads.geojson", import.meta.url);
const STOPS_FILE = new URL("../public/data/stops.geojson", import.meta.url);
const OUT_FILE = new URL("../public/data/routes.json", import.meta.url);

interface StopFeature {
  properties: { id: string; name: string | null; category: StopCategory };
  geometry: { coordinates: LonLat };
}

const fmtH = (s: number) => `${Math.floor(s / 3600)}h ${String(Math.round((s % 3600) / 60)).padStart(2, "0")}m`;

async function main() {
  const t0 = performance.now();
  const roads = JSON.parse(await readFile(ROADS_FILE, "utf8"));
  const stopsGeo = JSON.parse(await readFile(STOPS_FILE, "utf8"));
  const stops = stopsGeo.features as StopFeature[];

  // ---- graph + snapping
  const g = buildGraph(roads.features);
  const mainSize = g.component.filter((c) => c === g.mainComponent).length;
  console.log(`Road graph: ${g.n} nodes, ${g.targets.length} directed edges (main network ${mainSize} nodes)`);

  const points: { label: string; coord: LonLat }[] = [
    { label: `depot (${DEPOT.name})`, coord: [DEPOT.lon, DEPOT.lat] },
    ...stops.map((s) => ({ label: `${s.properties.id} ${s.properties.name ?? ""}`, coord: s.geometry.coordinates })),
  ];
  const snapped = points.map((p) => snapToGraph(g, p.coord));
  const far = snapped
    .map((s, i) => ({ ...s, label: points[i].label }))
    .filter((s) => s.distanceM > SNAP_WARN_M)
    .sort((a, b) => b.distanceM - a.distanceM);
  if (far.length) {
    console.warn(`${far.length} points are >${SNAP_WARN_M} m from a road in roads.geojson (route ends at the nearest road):`);
    for (const f of far.slice(0, 10)) console.warn(`  ${Math.round(f.distanceM)} m  ${f.label}`);
  }

  // ---- drive-time / distance matrix
  const nodes = snapped.map((s) => s.node);
  const targetSet = new Set(nodes);
  const N = nodes.length;
  const time: number[][] = [];
  const dist: number[][] = [];
  for (let i = 0; i < N; i++) {
    const sp = dijkstra(g, nodes[i], targetSet);
    time.push(nodes.map((v) => sp.timeS[v]));
    dist.push(nodes.map((v) => sp.lengthM[v]));
  }
  // One-way dead ends can make a direction unreachable — fall back to the reverse direction.
  let unreachable = 0;
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++)
      if (!Number.isFinite(time[i][j])) {
        unreachable++;
        time[i][j] = time[j][i];
        dist[i][j] = dist[j][i];
      }
  if (unreachable) console.warn(`${unreachable} one-way-unreachable pairs, used reverse direction`);
  console.log(`Matrix ${N}×${N} in ${Math.round(performance.now() - t0)} ms`);

  // ---- solve
  const service = [0, ...stops.map((s) => SERVICE_TIME_S[s.properties.category])];
  const t1 = performance.now();
  const result = solve({ time, service, vehicles: VEHICLES, capacity: CAPACITY, restarts: 40, seed: 42 });
  console.log(`Solved in ${Math.round(performance.now() - t1)} ms`);

  // ---- per-car output with leg stats and road geometry
  const cars = result.routes.map((route, ci) => {
    const seq = [0, ...route, 0];
    const coords: LonLat[] = [];
    let driveS = 0, serviceS = 0, distanceM = 0;
    const routeStops = [];

    for (let k = 1; k < seq.length; k++) {
      const a = seq[k - 1], b = seq[k];
      const sp = dijkstra(g, nodes[a], new Set([nodes[b]]));
      const path = pathTo(sp, nodes[b]).map((v) => g.coords[v]);
      coords.push(...(coords.length ? path.slice(1) : path));
      driveS += time[a][b];
      distanceM += dist[a][b];
      if (b !== 0) {
        const s = stops[b - 1].properties;
        const arrivalS = driveS + serviceS;
        serviceS += service[b];
        routeStops.push({
          id: s.id,
          name: s.name,
          category: s.category,
          lon: stops[b - 1].geometry.coordinates[0],
          lat: stops[b - 1].geometry.coordinates[1],
          legDistanceM: Math.round(dist[a][b]),
          legDriveS: Math.round(time[a][b]),
          serviceS: service[b],
          /** Seconds after leaving the depot (drive + earlier service). */
          arrivalS: Math.round(arrivalS),
        });
      }
    }

    return {
      id: ci + 1,
      stopCount: route.length,
      distanceM: Math.round(distanceM),
      driveS: Math.round(driveS),
      serviceS,
      totalS: Math.round(driveS + serviceS),
      stops: routeStops,
      geometry: { type: "LineString", coordinates: coords.map(([x, y]) => [round6(x), round6(y)]) },
    };
  });

  await writeFile(
    OUT_FILE,
    JSON.stringify({
      generated: new Date().toISOString(),
      stopsGenerated: stopsGeo.generated,
      depot: DEPOT,
      capacityPerCar: CAPACITY,
      serviceTimeS: SERVICE_TIME_S,
      cars,
    }) + "\n",
  );

  console.log(`\nWrote ${OUT_FILE.pathname}`);
  for (const c of cars) {
    console.log(
      `  Car ${c.id}: ${c.stopCount} stops, ${(c.distanceM / 1000).toFixed(1)} km, ` +
        `drive ${fmtH(c.driveS)} + stops ${fmtH(c.serviceS)} = ${fmtH(c.totalS)}`,
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
