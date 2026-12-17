import type { Car } from "../data/cars";
import "./CarBadge.css";

/** Brand logo in a square box (logos have different aspect ratios). */
export default function CarBadge({ car, size = 96 }: { car: Car; size?: number }) {
  return (
    <img
      className="car-badge"
      src={car.logo}
      alt={car.brand}
      width={size}
      height={size}
      draggable={false}
    />
  );
}
