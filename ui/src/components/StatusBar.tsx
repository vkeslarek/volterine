import { HintLine } from "./HintLine";
import { RunClock } from "./results/RunClock";
import { ZoomControl } from "./ZoomControl";
import { CircleAlert, CircleCheck, PanelBottom } from "lucide-react";

import { useStudio, useView } from "../hooks/useStudio";
import { useTab } from "../hooks/useTab";
import { Problems } from "../model/Problems";
import { States } from "../model/State";
import { PROBLEMS_LIST } from "./Overview";
import { Sentence } from "../model/Sentence";
import { Count } from "../model/Count";

/** Problems of the drawing, the grid point under the pointer and the zoom. */
export function StatusBar() {
  const studio = useStudio();
  const tab = useTab();
  const zoom = useView((state) => States.active(state)?.viewport.zoom);
  const pointer = useView((state) => state.pointer);
  const notice = useView((state) => state.notice);
  // The run in view when it goes, else any other that does.
  const running = useView(
    (state) => [States.run(state), ...Object.values(state.runs)].find((run) => States.busy(run))?.directory,
  );
  const open = useView((state) => state.results.open);
  const problems = tab === undefined ? [] : States.problems(tab);
  const [first] = problems;
  const count = Problems.places(problems);
  const quiet = tab === undefined || !Problems.judged(tab);
  return (
    <footer className="status">
      {notice === undefined ? null : (
        <button
          type="button"
          className="notice"
          title="Dismiss"
          onClick={() => {
            studio.store.set({ notice: undefined });
          }}
        >
          {Sentence.bare(notice)}
        </button>
      )}
      {tab === undefined || notice !== undefined ? null : (
        <button
          type="button"
          className={first === undefined ? "problems none" : quiet ? "problems" : "problems some"}
          title={first === undefined ? undefined : "Show the list"}
          onClick={() => {
            if (first !== undefined) {
              // With nothing chosen the panel at the right lists them all, with what would mend each.
              studio.editing.select([]);
              requestAnimationFrame(() => {
                document.getElementById(PROBLEMS_LIST)?.scrollIntoView({ block: "nearest" });
              });
            }
          }}
        >
          {first === undefined ? <CircleCheck size={13} /> : <CircleAlert size={13} />}
          {first === undefined ? "No problems" : `${Count.of(count, "problem")}: ${Sentence.bare(first.message)}`}
        </button>
      )}
      <HintLine />
      <span className="spring" />
      {open ? null : <RunClock status />}
      {running === undefined ? null : (
        <button
          type="button"
          className="running"
          title="Show the run"
          onClick={() => {
            studio.projects.activate(running);
            studio.results.area({ open: true });
          }}
        >
          Running {States.title(running)}…
        </button>
      )}
      {tab === undefined || tab.results.list.length === 0 ? null : (
        <button
          type="button"
          title={open ? "Close the results (Shift+F4)" : "Show the results (Shift+F4)"}
          aria-pressed={open}
          onClick={() => {
            studio.results.toggleOpen();
          }}
        >
          <PanelBottom size={14} />
          Results
        </button>
      )}
      {pointer === undefined ? null : (
        <span className="mono">
          x {pointer[0]} y {pointer[1]}
        </span>
      )}
      {zoom === undefined ? null : <ZoomControl zoom={zoom} />}
    </footer>
  );
}
