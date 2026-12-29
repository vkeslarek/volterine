import { useStudio } from "../../hooks/useStudio";
import { useSubjects } from "../../hooks/useSubjects";
import { Curves, type CurveName } from "../../model/Curve";
import type { FunctionEntry } from "../../model/Computed";
import { Measures } from "../../model/Measures";
import type { PlotState } from "../../model/Plot";
import { Picking } from "../../model/Picking";

/** A list of measurements to take of `curve`; one that needs a second curve or a number asks for it beside. */
export function MeasurePicker(props: {
  plot: PlotState;
  curve: CurveName;
  functions: readonly FunctionEntry[];
  done?: () => void;
}) {
  const studio = useStudio();
  const subjects = useSubjects();
  const { plot, curve } = props;
  const choices = Picking.choices(props.functions, plot.curves, curve, subjects);
  return (
    <select
      aria-label={`Measure ${subjects.name(curve)}`}
      value=""
      onChange={(event) => {
        const choice = choices.find((each) => each.key === event.target.value);
        if (choice !== undefined) {
          studio.results.change((current) => Measures.added(current, choice.asked));
          props.done?.();
        }
      }}
    >
      <option value="">Measure…</option>
      {choices.map((choice) => (
        <option key={`${choice.key} ${Curves.key(curve)}`} value={choice.key}>
          {choice.title}
        </option>
      ))}
    </select>
  );
}
