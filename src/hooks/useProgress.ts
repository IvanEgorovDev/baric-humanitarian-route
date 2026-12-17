import { useCallback, useEffect, useState } from "react";
import type { CarId } from "../data/cars";

const key = (car: CarId) => `baric.progress.car${car}`;

function load(car: CarId): Set<string> {
  try {
    const raw = localStorage.getItem(key(car));
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

/** Done stop ids for one car, persisted in localStorage (per device). */
export function useProgress(car: CarId) {
  const [done, setDone] = useState<Set<string>>(() => load(car));

  useEffect(() => {
    try {
      localStorage.setItem(key(car), JSON.stringify([...done]));
    } catch {
      /* storage unavailable — progress lives only in memory */
    }
  }, [car, done]);

  const setStopDone = useCallback((id: string, isDone: boolean) => {
    setDone((prev) => {
      if (prev.has(id) === isDone) return prev;
      const next = new Set(prev);
      if (isDone) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  const reset = useCallback(() => setDone(new Set()), []);

  return { done, setStopDone, reset };
}
