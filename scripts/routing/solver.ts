/**
 * Two-vehicle routing heuristic (min-max VRP with a shared depot).
 *
 * Index 0 is the depot; 1..n are stops. Each route is [0, s1, s2, ..., 0].
 * Objective: minimize the longer route's duration (drive + service), with a small
 * weight on total duration so routes don't take pointless detours.
 *
 * Pipeline per restart:
 *   1. Randomized nearest-neighbour giant tour, improved with 2-opt + Or-opt.
 *   2. Optimal split of the giant tour into 2 routes (respecting capacity).
 *   3. Local search: intra-route 2-opt / Or-opt, inter-route relocate / swap / 2-opt*.
 * Best of several seeded restarts wins (deterministic for a given input).
 */

export interface SolverInput {
  /** (n+1)×(n+1) drive times in seconds; asymmetric allowed. Row/col 0 = depot. */
  time: number[][];
  /** Service time per node in seconds (index 0 = depot, ignored). */
  service: number[];
  vehicles: number;
  capacity: number;
  restarts?: number;
  seed?: number;
}

export interface SolverResult {
  routes: number[][]; // stop indices (1..n) per vehicle, in visiting order, depot excluded
  durations: number[]; // seconds, drive + service, using the asymmetric matrix
}

const TOTAL_WEIGHT = 0.1;
const EPS = 1e-6;

type Matrix = Float64Array[];

/** Mulberry32 — tiny seeded PRNG for reproducible restarts. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function solve(input: SolverInput): SolverResult {
  const { vehicles, capacity, service } = input;
  if (vehicles !== 2) throw new Error("solver currently supports exactly 2 vehicles");
  const N = input.time.length;
  const n = N - 1;
  if (n > vehicles * capacity) throw new Error(`${n} stops exceed capacity ${vehicles}×${capacity}`);

  // Symmetrized costs for optimization (oneways are rare; the final direction uses the real matrix).
  const C: Matrix = Array.from({ length: N }, (_, i) =>
    Float64Array.from({ length: N }, (_, j) => (input.time[i][j] + input.time[j][i]) / 2),
  );

  const routeCost = (r: number[]) => {
    let c = 0;
    for (let i = 1; i < r.length; i++) c += C[r[i - 1]][r[i]] + service[r[i]];
    return c;
  };
  const objective = (costs: number[]) => Math.max(...costs) + TOTAL_WEIGHT * costs.reduce((a, b) => a + b, 0);

  const random = rng(input.seed ?? 42);
  const restarts = input.restarts ?? 12;
  let best: { routes: number[][]; obj: number } | null = null;

  for (let run = 0; run < restarts; run++) {
    // 1. Giant tour.
    const tour = nearestNeighbourTour(C, n, run === 0 ? 1 : 3, random);
    twoOpt(C, tour);
    orOpt(C, tour);
    twoOpt(C, tour);

    // 2. Split.
    const routes = splitTour(C, service, tour, capacity);

    // 3. Local search until no improvement.
    let costs = routes.map(routeCost);
    for (let iter = 0; iter < 50; iter++) {
      for (const r of routes) {
        twoOpt(C, r);
        orOpt(C, r);
      }
      costs = routes.map(routeCost);
      const before = objective(costs);
      interRoute(C, service, routes, capacity, objective);
      costs = routes.map(routeCost);
      if (objective(costs) > before - EPS) break;
    }

    const obj = objective(costs);
    if (!best || obj < best.obj) best = { routes: routes.map((r) => [...r]), obj };
  }

  // Pick the better driving direction per route with the real (asymmetric) matrix.
  const T = input.time;
  const realCost = (r: number[]) => {
    let c = 0;
    for (let i = 1; i < r.length; i++) c += T[r[i - 1]][r[i]] + service[r[i]];
    return c;
  };
  const final = best!.routes.map((r) => {
    const rev = [...r].reverse();
    return realCost(rev) < realCost(r) ? rev : r;
  });

  return {
    routes: final.map((r) => r.slice(1, -1)),
    durations: final.map(realCost),
  };
}

// ---------- construction ----------

/** Nearest-neighbour tour from the depot; picks randomly among the `k` nearest for diversity. */
function nearestNeighbourTour(C: Matrix, n: number, k: number, random: () => number): number[] {
  const unvisited = new Set<number>(Array.from({ length: n }, (_, i) => i + 1));
  const tour = [0];
  let cur = 0;
  while (unvisited.size) {
    const cands = [...unvisited].sort((a, b) => C[cur][a] - C[cur][b]).slice(0, k);
    const next = cands[Math.floor(random() * cands.length)];
    unvisited.delete(next);
    tour.push(next);
    cur = next;
  }
  tour.push(0);
  return tour;
}

/**
 * Optimal 2-way split of a giant tour [0, t1..tn, 0]: car A takes t1..tk, car B t(k+1)..tn,
 * minimizing the objective. O(n) with prefix sums.
 */
function splitTour(C: Matrix, service: number[], tour: number[], capacity: number): number[][] {
  const t = tour.slice(1, -1);
  const n = t.length;
  // prefix[i] = drive + service along t[0..i-1] (edges between consecutive stops + service).
  const prefix = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) prefix[i + 1] = prefix[i] + service[t[i]] + (i > 0 ? C[t[i - 1]][t[i]] : 0);

  let bestK = -1, bestObj = Infinity;
  for (let k = 1; k < n; k++) {
    if (k > capacity || n - k > capacity) continue;
    const a = C[0][t[0]] + prefix[k] + C[t[k - 1]][0];
    const b = C[0][t[k]] + (prefix[n] - prefix[k] - C[t[k - 1]][t[k]]) + C[t[n - 1]][0];
    const obj = Math.max(a, b) + TOTAL_WEIGHT * (a + b);
    if (obj < bestObj) { bestObj = obj; bestK = k; }
  }
  return [[0, ...t.slice(0, bestK), 0], [0, ...t.slice(bestK), 0]];
}

// ---------- intra-route improvement (route includes depot at both ends) ----------

function twoOpt(C: Matrix, r: number[]) {
  let improved = true;
  while (improved) {
    improved = false;
    for (let i = 0; i < r.length - 3; i++) {
      const a = r[i], b = r[i + 1];
      for (let j = i + 2; j < r.length - 1; j++) {
        const c = r[j], d = r[j + 1];
        const delta = C[a][c] + C[b][d] - C[a][b] - C[c][d];
        if (delta < -EPS) {
          reverse(r, i + 1, j);
          improved = true;
          break;
        }
      }
    }
  }
}

function reverse(r: number[], i: number, j: number) {
  while (i < j) {
    [r[i], r[j]] = [r[j], r[i]];
    i++; j--;
  }
}

/** Move segments of 1–3 stops to a better position (optionally reversed). */
function orOpt(C: Matrix, r: number[]) {
  let improved = true;
  while (improved) {
    improved = false;
    outer: for (let len = 1; len <= 3; len++) {
      for (let i = 1; i + len < r.length; i++) {
        const s0 = r[i], s1 = r[i + len - 1];
        const p = r[i - 1], nx = r[i + len];
        const removeGain = C[p][s0] + C[s1][nx] - C[p][nx];
        for (let k = 0; k < r.length - 1; k++) {
          if (k >= i - 1 && k <= i + len - 1) continue;
          const x = r[k], y = r[k + 1];
          const fwd = C[x][s0] + C[s1][y] - C[x][y];
          const rev = C[x][s1] + C[s0][y] - C[x][y];
          const ins = Math.min(fwd, rev);
          if (ins - removeGain < -EPS) {
            let seg = r.splice(i, len);
            if (rev < fwd) seg = seg.reverse();
            const at = k < i ? k + 1 : k + 1 - len;
            r.splice(at, 0, ...seg);
            improved = true;
            break outer;
          }
        }
      }
    }
  }
}

// ---------- inter-route improvement (2 routes) ----------

function interRoute(
  C: Matrix,
  service: number[],
  routes: number[][],
  capacity: number,
  objective: (costs: number[]) => number,
) {
  const cost = (r: number[]) => {
    let c = 0;
    for (let i = 1; i < r.length; i++) c += C[r[i - 1]][r[i]] + service[r[i]];
    return c;
  };
  let improved = true;
  let guard = 0;
  while (improved && guard++ < 10000) {
    improved = false;
    const costs = routes.map(cost);
    const current = objective(costs);

    // Relocate: move one stop from route a to the best position in route b.
    for (let a = 0; a < 2 && !improved; a++) {
      const b = 1 - a;
      const A = routes[a], B = routes[b];
      if (B.length - 2 >= capacity) continue;
      for (let i = 1; i < A.length - 1 && !improved; i++) {
        const u = A[i];
        const newA = costs[a] - (C[A[i - 1]][u] + C[u][A[i + 1]] - C[A[i - 1]][A[i + 1]]) - service[u];
        let bestK = -1, bestB = Infinity;
        for (let k = 0; k < B.length - 1; k++) {
          const nb = costs[b] + C[B[k]][u] + C[u][B[k + 1]] - C[B[k]][B[k + 1]] + service[u];
          if (nb < bestB) { bestB = nb; bestK = k; }
        }
        const nc = [0, 0];
        nc[a] = newA; nc[b] = bestB;
        if (objective(nc) < current - EPS) {
          A.splice(i, 1);
          B.splice(bestK + 1, 0, u);
          improved = true;
        }
      }
    }
    if (improved) continue;

    // Swap: exchange one stop of route 0 with one of route 1 (each placed in the other's slot).
    const [A, B] = routes;
    for (let i = 1; i < A.length - 1 && !improved; i++) {
      const u = A[i], pa = A[i - 1], na = A[i + 1];
      for (let j = 1; j < B.length - 1; j++) {
        const v = B[j], pb = B[j - 1], nb = B[j + 1];
        const ca = costs[0] - C[pa][u] - C[u][na] + C[pa][v] + C[v][na] - service[u] + service[v];
        const cb = costs[1] - C[pb][v] - C[v][nb] + C[pb][u] + C[u][nb] - service[v] + service[u];
        if (objective([ca, cb]) < current - EPS) {
          A[i] = v;
          B[j] = u;
          improved = true;
          break;
        }
      }
    }
    if (improved) continue;

    // 2-opt*: exchange tails. A=[..a_i | a_i+1..], B=[..b_j | b_j+1..] → A'=[..a_i, b_j+1..], B'=[..b_j, a_i+1..]
    const pre = (r: number[]) => {
      const p = new Float64Array(r.length);
      for (let k = 1; k < r.length; k++) p[k] = p[k - 1] + C[r[k - 1]][r[k]] + service[r[k]];
      return p;
    };
    const PA = pre(A), PB = pre(B);
    for (let i = 0; i < A.length - 1 && !improved; i++) {
      for (let j = 0; j < B.length - 1; j++) {
        const headA = i, tailA = A.length - 2 - i; // stop counts
        const headB = j, tailB = B.length - 2 - j;
        if (headA + tailB > capacity || headB + tailA > capacity) continue;
        if (headA + tailB === 0 || headB + tailA === 0) continue;
        const tailCostA = PA[A.length - 1] - PA[i + 1] + service[A[i + 1]]; // from a_i+1 to depot, incl. a_i+1 service
        const tailCostB = PB[B.length - 1] - PB[j + 1] + service[B[j + 1]];
        const ca = PA[i] + C[A[i]][B[j + 1]] + tailCostB;
        const cb = PB[j] + C[B[j]][A[i + 1]] + tailCostA;
        if (objective([ca, cb]) < current - EPS) {
          const newA = [...A.slice(0, i + 1), ...B.slice(j + 1)];
          const newB = [...B.slice(0, j + 1), ...A.slice(i + 1)];
          routes[0] = newA;
          routes[1] = newB;
          improved = true;
          break;
        }
      }
    }
  }
}
