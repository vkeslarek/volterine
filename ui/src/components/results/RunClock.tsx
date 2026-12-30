import { Fronts } from "../../model/Fronts";
import { useView } from "../../hooks/useStudio";
import { useTab } from "../../hooks/useTab";
import { Results } from "../../model/Results";
import { RunWords } from "../../model/RunWords";
import { States } from "../../model/State";

/**
 * The clock of the simulated time of the transient of the project in view, while a transient or a live run is shown or
 * a run goes. In the status line a live run has one only while it goes: stopped, it is none of the results.
 */
export function RunClock(props: { status?: boolean }) {
  const tab = useTab();
  const held = useView((state) => {
    const status = States.run(state)?.status;
    return status?.state === "paused" ? status.pausedAt : undefined;
  });
  const going = useView((state) => States.busy(States.run(state)));
  // A result that has no time shows no clock, unless a run goes.
  const timed = tab?.results.instrument === true || going || (tab && Results.shown(tab)?.analysis === "transient");
  const summary = tab?.results.instrument === true ? tab.results.live : tab && Fronts.of(tab.results, "transient");
  const over = props.status === true && tab?.results.instrument === true && summary?.state !== "running";
  const said = summary === undefined || over || timed !== true ? undefined : RunWords.clock(summary, held);
  return said === undefined ? null : (
    <span className="run-clock mono" aria-label="Simulated time">
      {said}
    </span>
  );
}
