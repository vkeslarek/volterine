import { useState, type ReactNode } from "react";

import { useStudio } from "../hooks/useStudio";
import type { RunSettings } from "../model/Design";
import { Recording } from "../model/Recording";
import { SelectField } from "./SelectField";
import { DisclosureSummary } from "./Disclosure";

/** The fields that are seldom used, under "More", the records last among them. */
export function RecordField(props: {
  settings: RunSettings;
  /** The other fields that are seldom used, before the records. */
  children?: ReactNode;
  /** Whether one of them holds a value, so that it stands open. */
  holds: boolean;
  /** Whether a fault stands in one of them, so that it is not closed: nothing else would show it. */
  stuck: boolean;
  /** Whether the analysis keeps records of a choice. */
  recorded: boolean;
}) {
  const studio = useStudio();
  const wanted = (props.recorded && props.settings.record !== undefined) || props.holds;
  // Once open for a value, it does not close under the person who clears it.
  const [stood, setStood] = useState(wanted);
  if (wanted && !stood) {
    setStood(true);
  }
  return (
    <details className="more" open={wanted || stood}>
      <DisclosureSummary
        onClick={(event) => {
          if (props.stuck) {
            event.preventDefault();
          }
        }}
      >
        More
      </DisclosureSummary>
      <div className="run-fields">
        {props.children}
        {props.recorded ? (
          <SelectField
            label="Records"
            value={props.settings.record ?? "auto"}
            choices={Recording.CHOICES}
            commit={(choice) => {
              studio.runner.record(Recording.read(choice));
            }}
          />
        ) : null}
      </div>
    </details>
  );
}
