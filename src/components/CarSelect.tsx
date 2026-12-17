import type { CSSProperties } from "react";
import { CARS, type CarId } from "../data/cars";
import CarBadge from "./CarBadge";
import "./CarSelect.css";

export default function CarSelect({ onSelect }: { onSelect: (car: CarId) => void }) {
  return (
    <main className="car-select">
      <h1 className="car-select-title">Select your gender</h1>
      <div className="car-select-options">
        {CARS.map((car) => (
          <button
            key={car.id}
            type="button"
            className="car-option"
            style={{ "--car-color": car.color } as CSSProperties}
            onClick={() => onSelect(car.id)}
          >
            <CarBadge car={car} />
            <span className="car-option-brand">{car.brand}</span>
            <span className="car-option-line" aria-hidden="true" />
            <span className="car-option-tagline">{car.tagline}</span>
          </button>
        ))}
      </div>
    </main>
  );
}
