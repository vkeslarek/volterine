import { useState } from "react";

import { useFunctions, useTarget } from "../../hooks/useComputed";
import { useChange } from "../../hooks/useCard";
import { useSubjects } from "../../hooks/useSubjects";
import { Computed } from "../../model/Computed";
import { Measures } from "../../model/Measures";
import { Picking } from "../../model/Picking";
import type { PlotState } from "../../model/Plot";
import type { ResultSummary } from "../../model/ResultAnswers";
import { ExpressionField } from "./ExpressionField";

/**
 * The one way to measure: a list of what can be measured on each curve of the plot in a result of this analysis, its
 * last line opening the field of a formula.
 */
export function MeasureList(props: { summary: ResultSummary; plot: PlotState }) {
  const change = useChange();
  const subjects = useSubjects();
  const functions = Computed.measurements(useFunctions(), props.summary);
  const target = useTarget(props.summary);
  const [typing, setTyping] = useState(false);
  const groups = Picking.list(functions, props.plot.curves, subjects);
  return (
    <>
      <select
        aria-label="Add a measurement"
        value=""
        onChange={(event) => {
          if (event.target.value === Picking.FORMULA.key) {
            setTyping(true);
            return;
          }
          const choice = groups.flatMap((group) => group.choices).find((each) => each.key === event.target.value);
          if (choice !== undefined) {
            change((current) => Measures.added(current, choice.asked));
          }
        }}
      >
        <option value="">+ measure</option>
        {groups.map((group) => (
          <optgroup key={group.key} label={group.title}>
            {group.choices.map((choice) => (
              <option key={choice.key} value={choice.key}>
                {choice.title}
              </option>
            ))}
          </optgroup>
        ))}
        <option value={Picking.FORMULA.key}>{Picking.FORMULA.title}</option>
      </select>
      {typing ? (
        <ExpressionField
          label="Measurement"
          wanted="number"
          functions={functions}
          target={target}
          accept={(text) => {
            change((current) => Measures.added(current, { kind: "typed", text }));
            setTyping(false);
          }}
          close={() => {
            setTyping(false);
          }}
        />
      ) : null}
    </>
  );
}
