import { useStudio } from "../../hooks/useStudio";
import type { ResultSummary } from "../../model/ResultAnswers";

/** Where the menu of a tab is open, and of which run. */
export interface MenuAt {
  readonly run: string;
  readonly left: number;
  readonly top: number;
}

/** The menu of the right button on the tab of a result. */
export function ResultMenu(props: { at: MenuAt; list: readonly ResultSummary[]; done: () => void }) {
  const studio = useStudio();
  const { at, list, done } = props;
  const runs = list.map((each) => each.run);
  const entries = [
    { label: "Close", runs: [at.run] },
    { label: "Close the others", runs: runs.filter((run) => run !== at.run) },
    { label: "Close all", runs },
  ];
  return (
    <ul className="menu result-menu" role="menu" style={{ left: at.left, top: at.top }} onPointerLeave={done}>
      {entries.map((entry) => (
        <li key={entry.label} role="none">
          <button
            type="button"
            role="menuitem"
            disabled={entry.runs.length === 0}
            onClick={() => {
              done();
              void studio.closing.close(entry.runs);
            }}
          >
            <span>{entry.label}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
