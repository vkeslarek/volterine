import { useState } from "react";

import { useFunctions, useMeasured, useTarget } from "../../hooks/useComputed";
import { useStudio } from "../../hooks/useStudio";
import { useSubjects } from "../../hooks/useSubjects";
import { Computed } from "../../model/Computed";
import { Curves } from "../../model/Curve";
import { Measures } from "../../model/Measures";
import type { PlotState } from "../../model/Plot";
import type { ResultSummary } from "../../model/ResultAnswers";
import { ExpressionField } from "./ExpressionField";
import { MeasurePicker } from "./MeasurePicker";
import { MeasureRow } from "./MeasureRow";

/** The measurements of a plot, beside the cursors: each with its value, or why the curve does not hold one. */
export function MeasurePanel(props: { summary: ResultSummary; plot: PlotState }) {
  const studio = useStudio();
  const subjects = useSubjects();
  const { summary, plot } = props;
  const answers = useMeasured(summary, plot);
  const functions = Computed.measurements(useFunctions(), summary);
  const target = useTarget(summary);
  const [chosen, setChosen] = useState("");
  const curve = plot.curves.find((each) => Curves.key(each) === chosen) ?? plot.curves[0];
  return (
    <section className="measures" aria-label="Measurements">
      <ul>
        {plot.measures.map((measure) => (
          <MeasureRow key={measure.id} plot={plot} measure={measure} answer={answers.get(measure.id)} />
        ))}
      </ul>
      {curve === undefined ? null : (
        <div className="measure-new">
          <select
            aria-label="Curve to measure"
            value={Curves.key(curve)}
            onChange={(event) => {
              setChosen(event.target.value);
            }}
          >
            {plot.curves.map((each) => (
              <option key={Curves.key(each)} value={Curves.key(each)}>
                {subjects.name(each)}
              </option>
            ))}
          </select>
          <MeasurePicker plot={plot} curve={curve} functions={functions} />
        </div>
      )}
      <ExpressionField
        label="Measurement"
        wanted="number"
        functions={functions}
        target={target}
        accept={(text) => {
          studio.results.change((current) => Measures.added(current, { kind: "typed", text }));
        }}
      />
    </section>
  );
}
