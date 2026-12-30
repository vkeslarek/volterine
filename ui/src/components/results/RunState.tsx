import { useView } from "../../hooks/useStudio";
import { RunWords } from "../../model/RunWords";
import { RunFault } from "../RunFault";
import { States } from "../../model/State";

/** How the run of the project in view goes, in the words of the top line. */
export function RunState() {
  const run = useView((state) => States.told(state));
  if (run === undefined) {
    return null;
  }
  const state = run.status?.state ?? "running";
  return (
    <span
      className={`run-state ${state}`}
      role="status"
      title={RunWords.compilingNow(run) ? "Later runs with the same parts start at once." : undefined}
    >
      {RunWords.state(run)}
    </span>
  );
}

/** What the run found, under the top line; `alone`, with no result to show, it takes the whole area. */
export function RunFaults(props: { alone: boolean }) {
  const issues = useView((state) => States.told(state)?.status?.issues);
  if (issues === undefined || issues.length === 0) {
    return null;
  }
  return (
    <div className={props.alone ? "run-faults whole" : "run-faults"}>
      {issues.map((issue, place) => (
        <RunFault key={place} issue={issue} />
      ))}
    </div>
  );
}
