/** Shared Overpass helpers for the data-fetch scripts. */

// south, west, north, east — Barič + surrounding villages (Obrenovac, Zabrežje,
// Mala Moštanica, Konatice, Umka, Sremčica edge). Adjust as the area is confirmed.
export const BBOX = [44.58, 20.15, 44.71, 20.4] as const;

const OVERPASS_URL = "https://overpass-api.de/api/interpreter";

const RETRY_STATUSES = new Set([429, 502, 503, 504]);
const MAX_ATTEMPTS = 5;

/** POSTs an Overpass QL query; retries with exponential backoff when the public server is busy. */
export async function overpass<T>(query: string): Promise<T[]> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(OVERPASS_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "baric-humanitarian-route/0.1",
      },
      body: new URLSearchParams({ data: query }),
    });
    if (res.ok) {
      const { elements } = (await res.json()) as { elements: T[] };
      return elements;
    }
    if (!RETRY_STATUSES.has(res.status) || attempt >= MAX_ATTEMPTS) {
      throw new Error(`Overpass error ${res.status}: ${(await res.text()).slice(0, 500)}`);
    }
    const waitS = 10 * 2 ** (attempt - 1);
    console.warn(`  Overpass busy (${res.status}), retrying in ${waitS}s (attempt ${attempt + 1}/${MAX_ATTEMPTS})…`);
    await new Promise((r) => setTimeout(r, waitS * 1000));
  }
}

export const round6 = (n: number) => Math.round(n * 1e6) / 1e6;
