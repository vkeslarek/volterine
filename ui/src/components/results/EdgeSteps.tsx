import { ChevronLeft, ChevronRight } from "lucide-react";

import { useCard } from "../../hooks/useCard";
import { useStudio } from "../../hooks/useStudio";
import type { PlotState } from "../../model/Plot";
import type { Frame } from "../../model/PlotLayout";
import { Stepping } from "../../model/Stepping";

/** For each cursor on a digital signal, a step to the edge before it and to the one after. */
export function EdgeSteps(props: { plot: PlotState; frames: readonly Frame[] }) {
  const studio = useStudio();
  const card = useCard();
  return (
    <>
      {Stepping.cursors(props.plot, props.frames).map((which) => (
        <div key={which} className="edge-steps">
          <button
            type="button"
            className="tool icon"
            aria-label={`Previous edge of cursor ${which.toUpperCase()}`}
            title="Previous edge [ [ ]"
            onClick={() => {
              void studio.hover.step(card, which, "previous");
            }}
          >
            <ChevronLeft size={14} />
          </button>
          <span>{which.toUpperCase()} edge</span>
          <button
            type="button"
            className="tool icon"
            aria-label={`Next edge of cursor ${which.toUpperCase()}`}
            title="Next edge [ ] ]"
            onClick={() => {
              void studio.hover.step(card, which, "next");
            }}
          >
            <ChevronRight size={14} />
          </button>
        </div>
      ))}
    </>
  );
}
