import { RotateCw } from "lucide-react";

import { useStudio, useView } from "../../hooks/useStudio";
import type { ResultAnalysis } from "../../model/ResultAnswers";
import { States } from "../../model/State";

/** The button that runs the analysis of a result again; its word goes where the line is narrow. */
export function RunAgain(props: { analysis: ResultAnalysis }) {
  const studio = useStudio();
  const busy = useView((state) => States.busy(States.run(state)));
  const label = "Run again";
  return (
    <button
      type="button"
      disabled={busy}
      aria-label={label}
      title={label}
      onClick={() => void studio.runner.start("start_run", [props.analysis])}
    >
      <RotateCw size={13} /> <span className="word">{label}</span>
    </button>
  );
}
