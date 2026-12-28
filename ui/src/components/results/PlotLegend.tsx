import { X } from "lucide-react";

import { useStudio } from "../../hooks/useStudio";
import { useSubjects } from "../../hooks/useSubjects";
import { Curves } from "../../model/Curve";
import { Legend } from "../../model/Legend";
import { Plot, type PlotState } from "../../model/Plot";
import type { ResultSummary } from "../../model/ResultAnswers";

/** The curves of a plot by name, each with a button that takes it out. */
export function PlotLegend(props: { summary: ResultSummary; plot: PlotState }) {
  const studio = useStudio();
  const subjects = useSubjects();
  const { summary, plot } = props;
  const phased = summary.signals.some((signal) => signal.phase !== undefined);
  return (
    <ul className="legend" aria-label="Curves">
      {Legend.entries(plot.curves, summary.signals, subjects).map((entry) => (
        <li key={Curves.key(entry.curve)} className={entry.missing === undefined ? "" : "missing"}>
          <span className={`swatch trace-${String(entry.curve.colour % 6)}`} />
          <span>{entry.name}</span>
          {entry.missing === undefined ? null : <em>{entry.missing}</em>}
          <button
            type="button"
            className="tool"
            aria-label={`Remove ${entry.name}`}
            onClick={() => {
              studio.results.change((current) => Plot.removed(current, entry.curve));
            }}
          >
            <X size={12} />
          </button>
        </li>
      ))}
      {phased ? (
        <li>
          <label>
            <input
              type="checkbox"
              checked={plot.wrapped}
              onChange={(event) => {
                const wrapped = event.target.checked;
                studio.results.change((current) => ({ ...current, wrapped, y: {} }));
              }}
            />
            wrap phase
          </label>
        </li>
      ) : null}
    </ul>
  );
}
