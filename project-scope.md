# Project Scope — Barič Humanitarian Route

> Status: **draft**. Sections marked _TBD_ will be clarified during implementation.

## 1. Purpose

After the recent plant explosion in Barič (Obrenovac municipality, Belgrade, Serbia), pamphlets with humanitarian aid information need to reach residents of Barič and nearby villages. Two cars do the distribution. The app:

1. Splits all distribution stops between the two cars and orders them efficiently (a two-vehicle Traveling Salesman / Vehicle Routing Problem).
2. Shows each driver their route on a map, with live position and progress through the stops.

## 2. Users

- **Drivers / passengers** of Car 1 and Car 2. They use a phone in the car, possibly with weak mobile signal.
- **Coordinator** (optional, later): sets up the stops and checks progress.

## 3. Core features (MVP)

| # | Feature | Notes |
|---|---------|-------|
| F1 | **Car selection** | Start screen titled "Select your gender" (a joke). Car 1 is the Renault, Car 2 the Škoda. The choice is remembered in `localStorage`; "Switch car" returns to the picker. |
| F2 | **Map** | OpenLayers with OpenStreetMap tiles, centered on Barič. |
| F3 | **Route display** | Shows the selected car's route line and numbered stops. The other car's route can be shown faded with a checkbox, off by default. |
| F4 | **Live position** | Browser Geolocation API (`watchPosition`) shows the car's position and heading on the map. |
| F5 | **Stop list and progress** | List of stops in order. Shows the next stop, distance to it, and a "Done" button per stop. Progress saved locally. |
| F6 | **Auto-advance** _(nice to have)_ | Offer to mark a stop done when the car is within about 50 m of it. |
| F7 | **Navigate to the next stop** | Button that opens the next stop in Google Maps or the system maps app for turn-by-turn directions. |

## 4. Out of scope for the MVP (possible later)

- Real-time sync between the two cars, e.g. seeing the other car's live position (needs a backend such as Firebase or Supabase).
- Rerouting when one car finishes early or a road is blocked.
- An admin UI for editing stops in the app (MVP edits a data file instead).
- Offline map tiles / PWA install.
- User accounts and authentication.

## 5. Stops / area

_TBD: final list and how points are chosen._

- **Area:** Barič plus surrounding settlements. Candidates to confirm: Mala Moštanica, Konatice, Zabrežje, Obrenovac town edge, Sremčica, Umka.
- **What a "stop" is:** a public place where pamphlets are left. Categories: humanitarian aid posts (no data yet), grocery shops, bus stops, mesna zajednica, dom kulture, pharmacies and clinics, churches.
- **Capacity:** each car carries 300 pamphlets, so there can be at most **600 stops** in total (300 per car).
- **Search area:** box 44.58–44.71 N, 20.15–20.40 E (`scripts/overpass.ts`). Keep it as is for now.
- **Sources** (`npm run fetch-stops` runs all three steps):
  - OSM via Overpass: `data/sources/osm-stops.json`
  - Overture Maps Places, latest release, via DuckDB: `data/sources/overture-stops.json`
  - Hand-edited `data/manual-stops.json`: extra stops (aid posts, gaps such as MZ Barič) and an `exclude` list of bad records
  - `npm run build-stops` merges them, removes duplicates (priority: manual > OSM > Overture), enforces the 600 cap (bus stops dropped first) and writes `public/data/stops.geojson`.
  - Google Places can't be used: its terms forbid storing the data locally.
- **Depot:** start and end point for both cars: Barička reka 87, Barič (44.64657 N, 20.26388 E, `src/data/depot.ts`).

## 6. Routing approach

The problem is a **multiple TSP / Vehicle Routing Problem with 2 vehicles**. It should use **road distances**, not straight lines.

### Implemented: compute routes ahead of time, fully local (`npm run routes`)

`scripts/build-routes.ts` writes `public/data/routes.json`. No routing API is used.

1. **Road graph** from `public/data/roads.geojson`. Edge weight is estimated drive time: length divided by an assumed speed per road class (`scripts/routing/graph.ts`). Respects one-way streets, including OSM's implied ones (roundabouts, motorways).
2. **Snapping:** each stop and the depot attach to the nearest node of the main road network. Stops more than 250 m from a road are reported.
3. **Drive-time / distance matrix** between all points, computed with Dijkstra (about 1 s for 360 points).
4. **Solver** (`scripts/routing/solver.ts`), for 2 cars with the depot as start and finish, up to 300 stops each:
   - minimizes the longer car's total time (driving plus time at stops), with a small weight on the combined total;
   - finds one good order through all stops, splits it into the two most even parts, then improves within each route (2-opt, Or-opt) and moves or swaps stops between the cars;
   - keeps the best of 40 seeded restarts, so results are the same on every run.
5. **Time at stops** (`SERVICE_TIME_S`): bus stop 1 min; shop, health and church 2 min; MZ and Dom kulture 3 min; aid post 5 min.
6. **Output:** for each car, the ordered stops with leg distance, leg drive time and arrival offset, the road polyline, and totals.

### Later option
Solve in the browser, e.g. "recompute the remaining stops from my current position".

## 7. Tech stack

- **Vite + React + TypeScript** (already set up)
- **OpenLayers** (`ol`): map, vector layers for routes and stops, geolocation
- **State:** React state plus `localStorage` (no state library needed for the MVP)
- **Styling:** plain CSS / CSS modules, mobile-first
- **Routing data:** OSRM or OpenRouteService, plus VROOM or a custom heuristic (build-time only)
- **Hosting:** any static host (GitHub Pages, Netlify, Vercel). Needs **HTTPS** for geolocation.

## 8. Proposed structure

```
src/
  data/
    stops.json          # input: distribution points
    routes.json         # generated: per-car ordered routes + geometry
  components/
    CarSelect.tsx       # Car 1 / Car 2 picker
    MapView.tsx         # OpenLayers map wrapper
    StopList.tsx        # ordered stops + done toggles
    NextStopPanel.tsx   # next stop, distance, navigate button
  hooks/
    useGeolocation.ts
    useProgress.ts      # done stops per car, persisted
  map/
    layers.ts           # route/stop/position layer + styles
  lib/
    geo.ts              # haversine, nearest-point helpers
  types.ts
scripts/
  build-routes.ts       # distance matrix → solve → routes.json
```

## 9. Milestones

1. **M0: Setup.** Install `ol`, basic full-screen map centered on Barič.
2. **M1: Data.** Collect the first list of stops (`stops.json`) and show them as markers.
3. **M2: Routing script.** Distance matrix, split into 2 cars, ordering, geometry, writes `routes.json`.
4. **M3: Car selection + route display.** Picker screen; selected route and numbered stops on the map.
5. **M4: Live tracking.** Geolocation marker, follow-me mode, next-stop panel, "Done" button, saved progress.
6. **M5: Field polish.** Mobile layout, large touch targets, Serbian/English labels, deploy over HTTPS, test drive.
7. **M6+ (optional):** live sync between cars, rerouting, offline tiles / PWA.

## 10. Open questions

- Should the two routes be balanced by time, number of stops, or number of pamphlets?
- Is it one day of distribution or several (multi-day split)?
- UI language: Serbian (Latin or Cyrillic), English, or both?
- Does each car need to see the other car live (this decides whether a backend is needed)?
- Are there areas to avoid, such as the exclusion zone around the plant or closed roads?
