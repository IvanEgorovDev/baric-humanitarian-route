import { STOP_CATEGORIES, STOP_CATEGORY_META, type StopCategory } from "../data/stopCategories";
import "./StopLegend.css";

interface Props {
  counts: Record<StopCategory, number> | null;
  visible: Set<StopCategory>;
  onToggle: (cat: StopCategory) => void;
}

export default function StopLegend({ counts, visible, onToggle }: Props) {
  return (
    <div className="stop-legend" role="group" aria-labelledby="stop-legend-title">
      <div id="stop-legend-title" className="stop-legend-title">
        Stops
      </div>
      {/* Hide categories with no stops (e.g. aid posts until there's data); they reappear automatically. */}
      {STOP_CATEGORIES.filter((cat) => (counts?.[cat] ?? 0) > 0).map((cat) => {
        const { label, color } = STOP_CATEGORY_META[cat];
        return (
          <label key={cat} className="stop-legend-row">
            <input type="checkbox" checked={visible.has(cat)} onChange={() => onToggle(cat)} />
            <span className="stop-legend-dot" style={{ background: color }} />
            <span className="stop-legend-label">{label}</span>
            <span className="stop-legend-count">{counts?.[cat]}</span>
          </label>
        );
      })}
    </div>
  );
}
