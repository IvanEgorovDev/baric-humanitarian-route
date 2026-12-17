/** Shared Overpass helpers for the data-fetch scripts. */

// south, west, north, east — Barič + surrounding villages (Obrenovac, Zabrežje,
// Mala Moštanica, Konatice, Umka, Sremčica edge). Adjust as the area is confirmed.
export const BBOX = [44.58, 20.15, 44.71, 20.4] as const;

/** Public Overpass instances, tried in turn when one is busy. */
const OVERPASS_URLS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];

const RETRY_STATUSES = new Set([429, 502, 503, 504]);
const MAX_ATTEMPTS = 6;
/** Reject mirrors whose OSM copy is older than this — recently mapped shops/pharmacies would be missing. */
const MAX_DATA_AGE_H = 48;

/** POSTs an Overpass QL query; rotates through mirrors with backoff when servers are busy. */
export async function overpass<T>(query: string): Promise<T[]> {
  for (let attempt = 1; ; attempt++) {
    const url = OVERPASS_URLS[(attempt - 1) % OVERPASS_URLS.length];
    let res: Response;
    try {
      res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": "baric-humanitarian-route/0.1",
        },
        body: new URLSearchParams({ data: query }),
      });
    } catch (err) {
      if (attempt >= MAX_ATTEMPTS) throw err;
      console.warn(`  ${new URL(url).host} unreachable (${(err as Error).message}), trying next…`);
      continue;
    }
    if (res.ok) {
      const body = await res.text();
      try {
        const json = JSON.parse(body) as {
          elements: T[];
          remark?: string;
          osm3s?: { timestamp_osm_base?: string };
        };
        // A timeout/memory error mid-query returns 200 with partial data and a "remark".
        if (json.remark?.includes("error")) throw new Error(json.remark);
        const base = json.osm3s?.timestamp_osm_base;
        const ageH = base ? (Date.now() - Date.parse(base)) / 3.6e6 : 0;
        if (ageH > MAX_DATA_AGE_H) throw new Error(`stale data (OSM as of ${base})`);
        console.log(`  ${new URL(url).host}: OSM data as of ${base}`);
        return json.elements;
      } catch (err) {
        if (err instanceof Error && !(err instanceof SyntaxError)) {
          if (attempt >= MAX_ATTEMPTS) throw err;
          console.warn(`  ${new URL(url).host} unusable result (${err.message}), trying next…`);
          continue;
        }
        // Some mirrors answer 200 with an XML/HTML error page (rate limit, timeout).
        if (attempt >= MAX_ATTEMPTS) throw new Error(`Overpass returned non-JSON: ${body.slice(0, 300)}`, { cause: err });
        console.warn(`  ${new URL(url).host} returned non-JSON (${body.slice(0, 120).replace(/\s+/g, " ")}…), trying next…`);
        continue;
      }
    }
    if (!RETRY_STATUSES.has(res.status) || attempt >= MAX_ATTEMPTS) {
      throw new Error(`Overpass error ${res.status}: ${(await res.text()).slice(0, 500)}`);
    }
    // Short wait when switching mirrors; back off once all have been tried.
    const waitS = attempt < OVERPASS_URLS.length ? 2 : 15 * 2 ** (attempt - OVERPASS_URLS.length);
    console.warn(`  ${new URL(url).host} busy (${res.status}), retrying in ${waitS}s (attempt ${attempt + 1}/${MAX_ATTEMPTS})…`);
    await new Promise((r) => setTimeout(r, waitS * 1000));
  }
}

export const round6 = (n: number) => Math.round(n * 1e6) / 1e6;
