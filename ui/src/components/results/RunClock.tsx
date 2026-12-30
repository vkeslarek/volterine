import { Fronts } from "../../model/Fronts";
import { useView } from "../../hooks/useStudio";
import { useTab } from "../../hooks/useTab";
import { RunWords } from "../../model/RunWords";
import { States } from "../../model/State";

/** The clock of the simulated time of the transient of the project in view, whatever analysis is shown. */
export function RunClock() {
  const tab = useTab();
  const held = useView((state) => {
    const status = States.run(state)?.status;
    return status?.state === "paused" ? status.pausedAt : undefined;
  });
  const summary = tab?.results.instrument === true ? tab.results.live : tab && Fronts.of(tab.results, "transient");
  const said = summary === undefined ? undefined : RunWords.clock(summary, held);
  return said === undefined ? null : (
    <span className="run-clock mono" aria-label="Simulated time">
      {said}
    </span>
  );
}
