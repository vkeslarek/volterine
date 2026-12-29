import { CircleAlert, CircleCheck } from "lucide-react";

import { useStudio, useView } from "../hooks/useStudio";
import { useTab } from "../hooks/useTab";
import { States } from "../model/State";

/** Problems of the drawing, the grid point under the pointer and the zoom. */
export function StatusBar() {
  const studio = useStudio();
  const tab = useTab();
  const zoom = useView((state) => States.active(state)?.viewport.zoom);
  const pointer = useView((state) => state.pointer);
  const notice = useView((state) => state.notice);
  const running = useView((state) => (States.busy(state.run) ? state.run?.directory : undefined));
  const open = useView((state) => state.results.open);
  const problems = tab === undefined ? [] : States.problems(tab);
  const [first] = problems;
  const count = problems.length;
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
          {notice}
        </button>
      )}
      {tab === undefined || notice !== undefined ? null : (
        <button
          type="button"
          className={first === undefined ? "problems" : "problems some"}
          onClick={() => {
            if (first?.element !== undefined) {
              studio.editing.reveal(first.element);
            }
          }}
        >
          {first === undefined ? <CircleCheck size={13} /> : <CircleAlert size={13} />}
          {first === undefined ? "No problems" : `${String(count)} problem${count > 1 ? "s" : ""}: ${first.message}`}
        </button>
      )}
      <span className="spring" />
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
      {tab === undefined || open || tab.results.list.length === 0 ? null : (
        <button
          type="button"
          title="Show the results (Shift+F4)"
          onClick={() => {
            studio.results.area({ open: true });
          }}
        >
          Results
        </button>
      )}
      {pointer === undefined ? null : (
        <span className="mono">
          x {pointer[0]} y {pointer[1]}
        </span>
      )}
      {zoom === undefined ? null : <span className="mono">{Math.round(zoom * 100)} %</span>}
    </footer>
  );
}
