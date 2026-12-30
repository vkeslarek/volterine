import { useStudio } from "../hooks/useStudio";
import { Answers, type Issue } from "../model/Answers";
import { DisclosureSummary } from "./Disclosure";
import { FaultRow } from "./FaultRow";

/** One fault of a run: in plain words, with a link to each part it names and the simulator's own words folded. */
export function RunFault(props: { issue: Issue }) {
  const studio = useStudio();
  const { issue } = props;
  const show = (name: string) => {
    studio.editing.show([name]);
    studio.store.set({ dialog: { kind: "none" } });
  };
  const { element } = issue;
  return (
    <div className="run-fault">
      <FaultRow
        words={issue.parts.length === 0 ? Answers.line(issue) : issue.message}
        names={issue.parts}
        show={show}
        place={
          element === undefined
            ? undefined
            : () => {
                show(element);
              }
        }
      >
        {issue.detail === undefined ? null : (
          <details>
            <DisclosureSummary>What the simulator said</DisclosureSummary>
            <p className="mono">{issue.detail}</p>
          </details>
        )}
      </FaultRow>
    </div>
  );
}
