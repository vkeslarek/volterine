import { Info, X } from "lucide-react";

import { useCard } from "../../hooks/useCard";
import { useStudio } from "../../hooks/useStudio";
import type { PlotState } from "../../model/Plot";

/** Says once that the newest result let go of what lay outside it. */
export function LetGoNote(props: { plot: PlotState }) {
  const studio = useStudio();
  const card = useCard();
  const { letGo } = props.plot;
  if (letGo === undefined) {
    return null;
  }
  return (
    <p className="peaks-note" role="status">
      <Info size={14} />
      <span>Outside this result, let go: {letGo.join(", ")}</span>
      <button
        type="button"
        className="tool icon"
        aria-label="Dismiss"
        title="Dismiss"
        onClick={() => {
          studio.results.settle((plot) => ({ ...plot, letGo: undefined }), card);
        }}
      >
        <X size={12} />
      </button>
    </p>
  );
}
