import { useSubjects } from "../../hooks/useSubjects";
import { Curves } from "../../model/Curve";
import { Legend } from "../../model/Legend";
import type { PlotState } from "../../model/Plot";
import type { ResultSummary } from "../../model/ResultAnswers";
import { LegendEntryView } from "../measure/LegendEntryView";
import { useChange } from "../../hooks/useCard";

/** The curves of a plot by name, each with a button that takes it out. `values` is for a chart that draws no phase. */
export function PlotLegend(props: {
  summary: ResultSummary;
  plot: PlotState;
  lacking: ReadonlyMap<string, string>;
  values?: boolean;
}) {
  const change = useChange();
  const subjects = useSubjects();
  const { summary, plot, lacking } = props;
  const phased = props.values !== true && summary.signals.some((signal) => signal.phase !== undefined);
  return (
    <ul className="legend" aria-label="Curves">
      {Legend.entries(plot.curves, summary.signals, subjects, lacking).map((entry) => (
        <LegendEntryView key={Curves.key(entry.curve)} summary={summary} plot={plot} entry={entry} />
      ))}
      {phased ? (
        <li>
          <label>
            <input
              type="checkbox"
              checked={plot.wrapped}
              onChange={(event) => {
                const wrapped = event.target.checked;
                change((current) => ({ ...current, wrapped, y: {} }));
              }}
            />
            wrap phase
          </label>
        </li>
      ) : null}
    </ul>
  );
}
