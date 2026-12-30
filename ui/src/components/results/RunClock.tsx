import { useView } from "../../hooks/useStudio";
import { useTab } from "../../hooks/useTab";
import { RunWords } from "../../model/RunWords";

/** The clock of the simulated time of the transient of the project in view, whatever analysis is shown. */
export function RunClock() {
  const tab = useTab();
  const held = useView((state) =>
    state.run?.directory === state.active && state.run.status?.state === "paused"
      ? state.run.status.pausedAt
      : undefined,
  );
  const summary =
    tab?.results.instrument === true
      ? tab.results.live
      : tab?.results.list.find((each) => each.analysis === "transient");
  const said = summary === undefined ? undefined : RunWords.clock(summary, held);
  return said === undefined ? null : (
    <span className="run-clock mono" aria-label="Simulated time">
      {said}
    </span>
  );
}
