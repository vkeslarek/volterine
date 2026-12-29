import { Square } from "lucide-react";

import { useStudio, useView } from "../../hooks/useStudio";
import { RunWords } from "../../model/RunWords";
import { States } from "../../model/State";
import { RunFault } from "../RunFault";

/** How the run of the project in view goes: its state, clock, share and Cancel, and what it found. */
export function RunState() {
  const studio = useStudio();
  const run = useView((state) => (state.run?.directory === state.active ? state.run : undefined));
  if (run === undefined || RunWords.quiet(run)) {
    return null;
  }
  const busy = States.busy(run);
  const state = run.status?.state ?? "running";
  return (
    <div className="run-strip">
      <p className={`run-state ${state}`} role="status">
        {RunWords.state(run)}
      </p>
      {busy ? (
        <>
          <progress value={run.status?.share} aria-label="Progress" />
          <button type="button" onClick={() => void studio.runner.cancel()}>
            <Square size={13} /> Cancel
          </button>
          <span className="hint">The first run of a new set of parts compiles them; this can take a minute.</span>
        </>
      ) : null}
      {run.left === undefined ? null : (
        <button type="button" onClick={() => void studio.runner.start("start_run", run.left)}>
          Run them
        </button>
      )}
      <div className="run-faults">
        {run.status?.issues.map((issue, place) => (
          <RunFault key={place} issue={issue} />
        ))}
      </div>
    </div>
  );
}
