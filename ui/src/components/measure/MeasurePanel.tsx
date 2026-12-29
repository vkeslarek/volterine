import { useMeasured } from "../../hooks/useComputed";
import type { PlotState } from "../../model/Plot";
import type { ResultSummary } from "../../model/ResultAnswers";
import { MeasureList } from "./MeasureList";
import { MeasureRow } from "./MeasureRow";

/** The measurements of a plot, beside the cursors: each with its value, or why the curve does not hold one. */
export function MeasurePanel(props: { summary: ResultSummary; plot: PlotState }) {
  const { summary, plot } = props;
  const answers = useMeasured(summary, plot);
  return (
    <section className="measures" aria-label="Measurements">
      <ul>
        {plot.measures.map((measure) => (
          <MeasureRow key={measure.id} plot={plot} measure={measure} answer={answers.get(measure.id)} />
        ))}
      </ul>
      {plot.curves.length === 0 ? null : <MeasureList summary={summary} plot={plot} />}
    </section>
  );
}
