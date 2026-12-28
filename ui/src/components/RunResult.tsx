import { useStudio } from "../hooks/useStudio";
import type { JobStatus } from "../model/Answers";
import { Plotting } from "../model/Plotting";
import { PlotView } from "./PlotView";
import { Readings } from "./Readings";

/** How a run goes and what came of it. */
export function RunResult(props: { status: JobStatus; checked: boolean }) {
  const studio = useStudio();
  const { status } = props;
  const { result } = status;
  const seconds = status.elapsed.toFixed(1);
  return (
    <div className="run-result">
      <p className={`run-state ${status.state}`} role="status">
        {status.state === "running" ? `${status.stage || "starting"}… ${seconds} s` : null}
        {status.state === "done" ? `${props.checked ? "Checked, no problems" : "Done"} in ${seconds} s` : null}
        {status.state === "failed" ? "Failed" : null}
        {status.state === "cancelled" ? "Cancelled" : null}
      </p>
      {status.state === "running" ? <progress value={status.share} aria-label="Progress" /> : null}
      {status.issues.map((issue, place) => (
        <button
          key={place}
          type="button"
          className="item fault-item"
          onClick={() => {
            if (issue.element !== undefined) {
              studio.editing.reveal(issue.element);
              studio.store.set({ dialog: { kind: "none" } });
            }
          }}
        >
          {issue.element === undefined ? "" : `${issue.element}: `}
          {issue.message}
        </button>
      ))}
      {result?.notes.map((note) => (
        <p key={note} className="note">
          {note}
        </p>
      ))}
      {result === undefined || result.readings.length === 0 ? null : <Readings readings={result.readings} />}
      {result?.scale === undefined
        ? null
        : Plotting.plots(result).map((plot) => (
            <PlotView
              key={plot.unit}
              plot={plot}
              scale={result.scale ?? { name: "", unit: "", logarithmic: false, values: [] }}
            />
          ))}
    </div>
  );
}
