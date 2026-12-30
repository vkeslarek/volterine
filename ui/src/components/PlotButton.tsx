import { Activity, ChartSpline } from "lucide-react";

import { useStudio, useView } from "../hooks/useStudio";
import { Results } from "../model/Results";
import { States } from "../model/State";

/** Gives the curve of the selected net or part to the plot, or takes it out. */
export function PlotButton() {
  const studio = useStudio();
  const offered = useView((state) => Results.plottable(state) !== undefined);
  const timed = useView((state) => Results.shown(States.active(state))?.analysis === "transient");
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
      {timed ? (
        <button
          type="button"
          onClick={() => {
            studio.results.scopeSelected();
          }}
        >
          <Activity size={14} /> Scope
        </button>
      ) : null}
    </>
  ) : null;
}
