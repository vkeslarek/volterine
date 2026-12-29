import { useView } from "../../hooks/useStudio";
import { RunWords } from "../../model/RunWords";
import { RunFault } from "../RunFault";

/** How the run of the project in view goes, in the words of the top line. */
export function RunState() {
  const run = useView((state) => (state.run?.directory === state.active ? state.run : undefined));
  if (run === undefined) {
    return null;
  }
  const state = run.status?.state ?? "running";
  return (
    <span className={`run-state ${state}`} role="status">
      {RunWords.state(run)}
    </span>
  );
}

/** What the run found, under the top line. */
export function RunFaults() {
  const issues = useView((state) => (state.run?.directory === state.active ? state.run.status?.issues : undefined));
  if (issues === undefined || issues.length === 0) {
    return null;
  }
  return (
    <div className="run-faults">
      {issues.map((issue, place) => (
        <RunFault key={place} issue={issue} />
      ))}
    </div>
  );
}
