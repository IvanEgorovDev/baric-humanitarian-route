import type { CarId } from "../data/cars";

const CAR_KEY = "baric.selectedCar";

/** `?car=1` / `?car=2` in the URL preselects a car (handy for sending each driver their link). */
function carFromUrl(): CarId | null {
  const v = new URLSearchParams(window.location.search).get("car");
  return v === "1" ? 1 : v === "2" ? 2 : null;
}

// localStorage can be missing or throw (private mode, blocked storage) — the app must still work.
export function loadSelectedCar(): CarId | null {
  const fromUrl = carFromUrl();
  if (fromUrl) {
    saveSelectedCar(fromUrl);
    return fromUrl;
  }
  try {
    const v = localStorage.getItem(CAR_KEY);
    return v === "1" ? 1 : v === "2" ? 2 : null;
  } catch {
    return null;
  }
}

export function saveSelectedCar(car: CarId | null) {
  try {
    if (car === null) localStorage.removeItem(CAR_KEY);
    else localStorage.setItem(CAR_KEY, String(car));
  } catch {
    /* ignore */
  }
}
