import { FastWords, type FastMark } from "../../model/FastWords";
import { Ruler, X } from "lucide-react";

import { useFunctions } from "../../hooks/useComputed";
import { useSubjects } from "../../hooks/useSubjects";
import type { Answered } from "../../model/Computed";
import { Measures, type Measure } from "../../model/Measures";
import { ReadingsPanel } from "../../model/ReadingsPanel";
import type { PlotState } from "../../model/Plot";
import { useChange } from "../../hooks/useCard";

/** One measurement: what it asks, its value or why there is none, and its range. */
export function MeasureRow(props: {
  plot: PlotState;
  measure: Measure;
  answer: Answered | undefined;
  fast?: FastMark | undefined;
  /** Whether the value is over the rows of a run that still goes. */
  soFar?: boolean;
}) {
  const change = useChange();
  const subjects = useSubjects();
  const functions = useFunctions();
  const { measure, answer, plot } = props;
  const line = ReadingsPanel.line(measure, answer, subjects, functions, props.fast);
  const text = line.title;
  const cursors = plot.a !== undefined && plot.b !== undefined;
  return (
    <li>
      <span className="measure-name" title={line.title}>
        {line.name}
      </span>
      {line.known ? (
        <strong title={props.fast === undefined ? undefined : FastWords.from(props.fast)}>
          {line.mark}
          {line.value}
          {props.soFar === true ? " so far" : ""}
        </strong>
      ) : (
        <em>{line.value}</em>
      )}
      {line.note === undefined ? null : <small>{line.note}</small>}
      <button
        type="button"
        className="tool"
        aria-label={`Between the cursors: ${text}`}
        aria-pressed={measure.between}
        title={cursors ? "Over what lies between A and B" : "Put A and B on the curve to measure between them"}
        disabled={!cursors}
        onClick={() => {
          change((current) => Measures.switched(current, measure.id));
        }}
      >
        <Ruler size={12} />
        A–B
      </button>
      <button
        type="button"
        className="tool icon"
        aria-label={`Remove measurement ${text}`}
        onClick={() => {
          change((current) => Measures.removed(current, measure.id));
        }}
      >
        <X size={12} />
      </button>
    </li>
  );
}
