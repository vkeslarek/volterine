import { useStudio } from "../hooks/useStudio";
import type { RunSettings } from "../model/Design";
import { Recording } from "../model/Recording";
import { SelectField } from "./SelectField";

/** What a run records, under "More". */
export function RecordField(props: { settings: RunSettings }) {
  const studio = useStudio();
  return (
    <details className="more" open={props.settings.record !== undefined}>
      <summary>More</summary>
      <SelectField
        label="Records"
        value={props.settings.record ?? "auto"}
        choices={Recording.CHOICES}
        commit={(choice) => {
          studio.runner.record(Recording.read(choice));
        }}
      />
    </details>
  );
}
