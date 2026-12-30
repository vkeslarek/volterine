import { Fragment } from "react";

import { useStudio } from "../hooks/useStudio";
import { Answers, type Issue } from "../model/Answers";
import { DisclosureSummary } from "./Disclosure";
import { Said } from "./Said";

/** One fault of a run: in plain words, with a link to each part it names and the simulator's own words folded. */
export function RunFault(props: { issue: Issue }) {
  const studio = useStudio();
  const { issue } = props;
  const show = (names: readonly string[]) => {
    studio.editing.show(names);
    studio.store.set({ dialog: { kind: "none" } });
  };
  if (issue.parts.length === 0) {
    return (
      <button
        type="button"
        className="item fault-item"
        onClick={() => {
          if (issue.element !== undefined) {
            show([issue.element]);
          }
        }}
      >
        <Said words={Answers.line(issue)} />
      </button>
    );
  }
  return (
    <div className="run-fault">
      <p className="fault-item">
        <Said words={issue.message} />
      </p>
      <p>
        Show{" "}
        {issue.parts.map((name, place) => (
          <Fragment key={name}>
            {place === 0 ? null : ", "}
            <button
              type="button"
              className="part-link"
              onClick={() => {
                show([name]);
              }}
            >
              {name}
            </button>
          </Fragment>
        ))}
      </p>
      {issue.detail === undefined ? null : (
        <details>
          <DisclosureSummary>What the simulator said</DisclosureSummary>
          <p className="mono">{issue.detail}</p>
        </details>
      )}
    </div>
  );
}
