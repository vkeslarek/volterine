import { ChartSpline } from "lucide-react";

import { useStudio, useView } from "../hooks/useStudio";
import { Results } from "../model/Results";

/** Gives the curve of the selected net or part to the plot, or takes it out. */
export function PlotButton() {
  const studio = useStudio();
  const offered = useView((state) => Results.plottable(state) !== undefined);
  return offered ? (
    <>
      <button
        type="button"
        title="Ctrl+click on a net or terminal does the same"
        onClick={() => {
          studio.results.plotSelected();
        }}
      >
        <ChartSpline size={14} /> Plot
      </button>
    </>
  ) : null;
}
