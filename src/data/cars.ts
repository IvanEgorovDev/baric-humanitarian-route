export type CarId = 1 | 2;

export interface Car {
  id: CarId;
  brand: "Škoda" | "Renault";
  color: string;
  /** Logo image under public/ */
  logo: string;
  /** Easter egg shown under the colour line on the car selection screen. */
  tagline: string;
}

const base = import.meta.env.BASE_URL;

export const CARS: readonly Car[] = [
  { id: 1, brand: "Škoda", color: "#1c7ed6", logo: `${base}data/skoda.png`, tagline: "турбина дует ваг пиздует" },
  { id: 2, brand: "Renault", color: "#d6336c", logo: `${base}data/Renault.svg`, tagline: "Vive le France" },
];

export const carById = (id: CarId) => CARS.find((c) => c.id === id)!;
export const otherCarId = (id: CarId): CarId => (id === 1 ? 2 : 1);
