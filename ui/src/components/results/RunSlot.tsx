import { Square } from "lucide-react";

import { useStudio, useView } from "../../hooks/useStudio";
import type { ResultSummary } from "../../model/ResultAnswers";
import { RunWords } from "../../model/RunWords";
import { States } from "../../model/State";
import { RunAgain } from "./RunAgain";

/**
 * The place of the top line that is the run's: its share and Cancel while it goes, the run of what was left, and Run
 * again for a result that is older than the drawing or gone.
 */
export function RunSlot(props: { summary: ResultSummary | undefined }) {
  const studio = useStudio();
  const run = useView((state) => (state.run?.directory === state.active ? state.run : undefined));
  const { summary } = props;
  const left = run?.left;
  return (
    <span className="run-slot">
      {run !== undefined && States.busy(run) ? (
        <>
          <progress value={run.status?.share} aria-label="Progress" />
          <span className="run-share">{RunWords.progress(run)}</span>
          <button type="button" onClick={() => void studio.runner.cancel()}>
            <Square size={13} /> Cancel
          </button>
        </>
      ) : null}
      {left === undefined ? null : (
        <button type="button" onClick={() => void studio.runner.start("start_run", left)}>
          Run them
        </button>
      )}
      {summary !== undefined && (summary.stale || summary.gone !== undefined) ? (
        <RunAgain analysis={summary.analysis} />
      ) : null}
    </span>
  );
}
