import { useStudio, useView } from "../../hooks/useStudio";
import { RunWords } from "../../model/RunWords";
import { States } from "../../model/State";
import { ScopeLine } from "./ScopeLine";

/** The pace of the live run that goes: how much of its time passes in a second, and how much is reached. */
export function PaceChoice() {
  const studio = useStudio();
  const run = useView((state) => {
    const found = States.run(state);
    return States.living(found) ? found : undefined;
  });
  if (run?.status?.stage !== "running") {
    return null;
  }
  const { reached } = run.status;
  return (
    <ScopeLine label="Pace" className="pace">
      <select
        aria-label="Pace"
        value={run.pace === undefined ? "" : String(run.pace)}
        onChange={(event) => {
          void studio.runner.pace(event.target.value === "" ? undefined : Number(event.target.value));
        }}
      >
        <option value="">as fast as it can</option>
        {RunWords.PACES.map((pace) => (
          <option key={pace} value={String(pace)}>
            {RunWords.paceOf(pace)}
          </option>
        ))}
      </select>
      {reached === undefined ? null : (
        <span className="mono" role="status">
          {RunWords.reached(reached, run.pace)}
        </span>
      )}
    </ScopeLine>
  );
}
