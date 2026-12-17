/**
 * Road graph built from public/data/roads.geojson, plus Dijkstra shortest paths.
 * Edge weight = estimated driving time (length / speed by road class).
 */
import { haversineM, type LonLat } from "./geo.ts";

/** Assumed average speeds (km/h) — rural Serbia, includes slowing for junctions. */
const SPEED_KMH: Record<string, number> = {
  motorway: 90, motorway_link: 50, trunk: 70, trunk_link: 40,
  primary: 55, primary_link: 35, secondary: 50, secondary_link: 35,
  tertiary: 40, tertiary_link: 30, unclassified: 30, residential: 25, living_street: 10,
};
const DEFAULT_SPEED_KMH = 25;

interface RoadFeature {
  properties: { highway: string | null; oneway: 1 | -1 | 0 | boolean };
  geometry: { coordinates: LonLat[] };
}

export interface Graph {
  n: number;
  coords: LonLat[];
  /** CSR adjacency: edges of node u are offsets[u]..offsets[u+1]-1. */
  offsets: Int32Array;
  targets: Int32Array;
  timeS: Float64Array;
  lengthM: Float64Array;
  /** Weakly-connected component id per node. */
  component: Int32Array;
  mainComponent: number;
}

export function buildGraph(features: RoadFeature[]): Graph {
  const index = new Map<string, number>();
  const coords: LonLat[] = [];
  const nodeId = (c: LonLat) => {
    const key = `${c[0]},${c[1]}`;
    let id = index.get(key);
    if (id === undefined) {
      id = coords.length;
      index.set(key, id);
      coords.push(c);
    }
    return id;
  };

  const from: number[] = [], to: number[] = [], time: number[] = [], len: number[] = [];
  const addEdge = (u: number, v: number, t: number, l: number) => {
    from.push(u); to.push(v); time.push(t); len.push(l);
  };

  for (const f of features) {
    const speedMs = ((SPEED_KMH[f.properties.highway ?? ""] ?? DEFAULT_SPEED_KMH) * 1000) / 3600;
    const ow = f.properties.oneway === true ? 1 : f.properties.oneway === false ? 0 : f.properties.oneway;
    const c = f.geometry.coordinates;
    for (let i = 1; i < c.length; i++) {
      const u = nodeId(c[i - 1]);
      const v = nodeId(c[i]);
      if (u === v) continue;
      const l = haversineM(c[i - 1], c[i]);
      const t = l / speedMs;
      if (ow !== -1) addEdge(u, v, t, l);
      if (ow !== 1) addEdge(v, u, t, l);
    }
  }

  const n = coords.length;
  const offsets = new Int32Array(n + 1);
  for (const u of from) offsets[u + 1]++;
  for (let i = 0; i < n; i++) offsets[i + 1] += offsets[i];
  const fill = offsets.slice(0, n);
  const targets = new Int32Array(from.length);
  const timeS = new Float64Array(from.length);
  const lengthM = new Float64Array(from.length);
  for (let e = 0; e < from.length; e++) {
    const pos = fill[from[e]]++;
    targets[pos] = to[e];
    timeS[pos] = time[e];
    lengthM[pos] = len[e];
  }

  // Weakly-connected components (union-find), to snap stops only onto the main network.
  const parent = Int32Array.from({ length: n }, (_, i) => i);
  const find = (x: number): number => {
    while (parent[x] !== x) x = parent[x] = parent[parent[x]];
    return x;
  };
  for (let e = 0; e < from.length; e++) parent[find(from[e])] = find(to[e]);
  const component = new Int32Array(n);
  const sizes = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    component[i] = find(i);
    sizes.set(component[i], (sizes.get(component[i]) ?? 0) + 1);
  }
  const mainComponent = [...sizes.entries()].sort((a, b) => b[1] - a[1])[0][0];

  return { n, coords, offsets, targets, timeS, lengthM, component, mainComponent };
}

/** Nearest node of the main component to a point (brute force; ~10^4 nodes is fine). */
export function snapToGraph(g: Graph, p: LonLat): { node: number; distanceM: number } {
  let best = -1, bestD = Infinity;
  for (let i = 0; i < g.n; i++) {
    if (g.component[i] !== g.mainComponent) continue;
    const d = haversineM(p, g.coords[i]);
    if (d < bestD) { bestD = d; best = i; }
  }
  return { node: best, distanceM: bestD };
}

/** Binary min-heap keyed by float priority. */
class MinHeap {
  private keys: number[] = [];
  private vals: number[] = [];
  get size() { return this.keys.length; }
  push(key: number, val: number) {
    const k = this.keys, v = this.vals;
    let i = k.length;
    k.push(key); v.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] <= key) break;
      k[i] = k[p]; v[i] = v[p]; i = p;
    }
    k[i] = key; v[i] = val;
  }
  pop(): [number, number] {
    const k = this.keys, v = this.vals;
    const topK = k[0], topV = v[0];
    const lastK = k.pop()!, lastV = v.pop()!;
    if (k.length) {
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i, mk = lastK;
        if (l < k.length && k[l] < mk) { m = l; mk = k[l]; }
        if (r < k.length && k[r] < mk) m = r;
        if (m === i) break;
        k[i] = k[m]; v[i] = v[m]; i = m;
      }
      k[i] = lastK; v[i] = lastV;
    }
    return [topK, topV];
  }
}

export interface ShortestPaths {
  timeS: Float64Array;
  lengthM: Float64Array;
  prev: Int32Array;
}

/** Fastest paths from `source` to all nodes (or until all `targets` are settled). */
export function dijkstra(g: Graph, source: number, targets?: Set<number>): ShortestPaths {
  const time = new Float64Array(g.n).fill(Infinity);
  const length = new Float64Array(g.n).fill(Infinity);
  const prev = new Int32Array(g.n).fill(-1);
  const done = new Uint8Array(g.n);
  let remaining = targets ? targets.size : -1;
  time[source] = 0;
  length[source] = 0;
  const heap = new MinHeap();
  heap.push(0, source);
  while (heap.size) {
    const [t, u] = heap.pop();
    if (done[u]) continue;
    done[u] = 1;
    if (targets?.has(u) && --remaining === 0) break;
    for (let e = g.offsets[u]; e < g.offsets[u + 1]; e++) {
      const v = g.targets[e];
      const nt = t + g.timeS[e];
      if (nt < time[v]) {
        time[v] = nt;
        length[v] = length[u] + g.lengthM[e];
        prev[v] = u;
        heap.push(nt, v);
      }
    }
  }
  return { timeS: time, lengthM: length, prev };
}

/** Node path source → target from a dijkstra() result (source is implied by prev chain). */
export function pathTo(sp: ShortestPaths, target: number): number[] {
  const path: number[] = [];
  for (let v = target; v !== -1; v = sp.prev[v]) path.push(v);
  return path.reverse();
}
