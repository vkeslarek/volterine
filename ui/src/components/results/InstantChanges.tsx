import { useInstant } from "../../hooks/useInstant";
import type { PlotState } from "../../model/Plot";
import type { Frame } from "../../model/PlotLayout";
import type { ResultSummary } from "../../model/ResultAnswers";
import { Stepping } from "../../model/Stepping";

/** Of each cursor, the digital signals that changed several times where it stands. */
export function InstantChanges(props: { summary: ResultSummary; plot: PlotState; frames: readonly Frame[] }) {
  const { summary, plot } = props;
  const levels = Stepping.levels(props.frames);
  const columns = levels.map((level) => level.column);
  const atA = useInstant(summary, columns, plot.a?.at);
  const atB = useInstant(summary, columns, plot.b?.at);
  const lines = [...Stepping.told("A", levels, atA), ...Stepping.told("B", levels, atB)];
  return lines.length === 0 ? null : (
    <ul className="instant-changes" aria-label="Changes at one instant">
      {lines.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  );
}
