import { STOP_CATEGORIES, STOP_CATEGORY_META, type StopCategory } from "../data/stopCategories";
import "./StopLegend.css";

interface Props {
  counts: Record<StopCategory, number> | null;
  visible: Set<StopCategory>;
  onToggle: (cat: StopCategory) => void;
}

export default function StopLegend({ counts, visible, onToggle }: Props) {
  return (
    <fieldset className="stop-legend">
      <legend>Stops</legend>
      {STOP_CATEGORIES.map((cat) => {
        const { label, color } = STOP_CATEGORY_META[cat];
        return (
          <label key={cat} className="stop-legend-row">
            <input type="checkbox" checked={visible.has(cat)} onChange={() => onToggle(cat)} />
            <span className="stop-legend-dot" style={{ background: color }} />
            <span className="stop-legend-label">{label}</span>
            <span className="stop-legend-count">{counts ? counts[cat] : "…"}</span>
          </label>
        );
      })}
    </fieldset>
  );
}
