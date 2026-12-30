import { useGoing, useMeasured } from "../../hooks/useComputed";
import type { PlotState } from "../../model/Plot";
import type { ResultSummary } from "../../model/ResultAnswers";
import { MeasureRow } from "./MeasureRow";

/** The measurements of a plot, beside the cursors: each with its value, or why the curve does not hold one. */
export function MeasurePanel(props: { summary: ResultSummary; plot: PlotState }) {
  const { summary, plot } = props;
  const answers = useMeasured(summary, plot);
  const going = useGoing(summary);
  return (
    <section className="measures" aria-label="Measurements">
      <ul>
        {plot.measures.map((measure) => (
          <MeasureRow
            key={measure.id}
            plot={plot}
            measure={measure}
            answer={answers.get(measure.id)}
            fast={summary.fast}
            soFar={going}
          />
        ))}
      </ul>
    </section>
  );
}
