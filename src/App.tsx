import { useState } from "react";
import "./App.css";
import MapView from "./components/MapView";
import CarSelect from "./components/CarSelect";
import type { CarId } from "./data/cars";
import { loadSelectedCar, saveSelectedCar } from "./lib/storage";

function App() {
  const [car, setCar] = useState<CarId | null>(loadSelectedCar);

  const selectCar = (next: CarId | null) => {
    saveSelectedCar(next);
    setCar(next);
  };

  if (car === null) return <CarSelect onSelect={selectCar} />;

  return (
    <main className="app">
      <MapView key={car} car={car} onSwitchCar={() => selectCar(null)} />
    </main>
  );
}

export default App;
