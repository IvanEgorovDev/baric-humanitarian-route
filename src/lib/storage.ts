import type { CarId } from "../data/cars";

const CAR_KEY = "baric.selectedCar";

// localStorage can be missing or throw (private mode, blocked storage) — the app must still work.
export function loadSelectedCar(): CarId | null {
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
