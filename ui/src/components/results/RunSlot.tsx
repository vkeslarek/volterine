import { Pause, Play, Square } from "lucide-react";

import { useStudio, useView } from "../../hooks/useStudio";
import type { ResultSummary } from "../../model/ResultAnswers";
import { RunWords } from "../../model/RunWords";
import { States } from "../../model/State";
import { RunAgain } from "./RunAgain";

/**
 * The place of the top line that is the run's: its share and what can be told it while it goes, the run of what was left, and Run
 * again for a result that is older than the drawing or gone.
 */
export function RunSlot(props: { summary: ResultSummary | undefined }) {
  const studio = useStudio();
  // A live run is told and stopped on its scope, not on the tab of a result.
  const run = useView((state) => States.told(state));
  const { summary } = props;
  const left = run?.left;
  return (
    <span className="run-slot">
      {run !== undefined && States.busy(run) ? (
        <>
          <progress value={run.status?.share} aria-label="Progress" />
          <span className="run-share">{RunWords.progress(run)}</span>
          {RunWords.offers(run).map((offer) => {
            const [icon, words, act] = {
              pause: [Pause, "Pause", () => studio.runner.pause()] as const,
              continue: [Play, "Continue", () => studio.runner.resume()] as const,
              stop: [Square, "Stop", () => studio.runner.stop()] as const,
              cancel: [Square, "Cancel", () => studio.runner.stop()] as const,
            }[offer];
            const Icon = icon;
            return (
              <button key={offer} type="button" onClick={() => void act()}>
                <Icon size={13} /> {words}
              </button>
            );
          })}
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
