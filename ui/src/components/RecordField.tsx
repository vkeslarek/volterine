import { useState, type ReactNode } from "react";

import { useStudio } from "../hooks/useStudio";
import type { RunSettings } from "../model/Design";
import { Recording } from "../model/Recording";
import { SelectField } from "./SelectField";
import { DisclosureSummary } from "./Disclosure";

/** What a run records, under "More". */
export function RecordField(props: {
  settings: RunSettings;
  /** The other fields that are seldom used, before the records. */
  children?: ReactNode;
  /** Whether one of them holds a value, so that it stands open. */
  holds?: boolean;
}) {
  const studio = useStudio();
  const wanted = props.settings.record !== undefined || props.holds === true;
  // Once open for a value, it does not close under the person who clears it.
  const [stood, setStood] = useState(wanted);
  if (wanted && !stood) {
    setStood(true);
  }
  return (
    <details className="more" open={wanted || stood}>
      <DisclosureSummary>More</DisclosureSummary>
      <div className="run-fields">
        {props.children}
        <SelectField
          label="Records"
          value={props.settings.record ?? "auto"}
          choices={Recording.CHOICES}
          commit={(choice) => {
            studio.runner.record(Recording.read(choice));
          }}
        />
      </div>
    </details>
  );
}
