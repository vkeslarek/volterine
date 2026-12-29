import { Ruler, X } from "lucide-react";

import { useStudio } from "../../hooks/useStudio";
import { useSubjects } from "../../hooks/useSubjects";
import type { Answered } from "../../model/Computed";
import { Measures, type Measure } from "../../model/Measures";
import type { PlotState } from "../../model/Plot";
import { CursorFacts } from "../../model/Readings";

/** One measurement: what it asks, its value or why there is none, and its range. */
export function MeasureRow(props: { plot: PlotState; measure: Measure; answer: Answered | undefined }) {
  const studio = useStudio();
  const subjects = useSubjects();
  const { measure, answer, plot } = props;
  const text = Measures.text(measure, subjects);
  const cursors = plot.a !== undefined && plot.b !== undefined;
  return (
    <li>
      <span className="measure-name" title={text}>
        {text}
      </span>
      {answer?.kind === "number" ? (
        <strong>{CursorFacts.written(answer.value, answer.unit)}</strong>
      ) : (
        <em>{CursorFacts.lack(answer)}</em>
      )}
      {answer?.kind === "number" && answer.note !== undefined ? <small>{answer.note}</small> : null}
      <button
        type="button"
        className="tool"
        aria-label={`Between the cursors: ${text}`}
        aria-pressed={measure.between}
        title={cursors ? "Over what lies between A and B" : "Put A and B on the curve to measure between them"}
        disabled={!cursors}
        onClick={() => {
          studio.results.change((current) => Measures.switched(current, measure.id));
        }}
      >
        <Ruler size={12} />
        A–B
      </button>
      <button
        type="button"
        className="tool"
        aria-label={`Remove measurement ${text}`}
        onClick={() => {
          studio.results.change((current) => Measures.removed(current, measure.id));
        }}
      >
        <X size={12} />
      </button>
    </li>
  );
}
