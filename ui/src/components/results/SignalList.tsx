import { useState } from "react";

import { useStudio } from "../../hooks/useStudio";
import { Curves } from "../../model/Curve";
import type { PlotState } from "../../model/Plot";
import type { ResultSummary } from "../../model/ResultAnswers";
import { SignalRows } from "../../model/SignalRows";

/** Every signal the run recorded: a press puts its curve in the plot or takes it out. */
export function SignalList(props: { summary: ResultSummary; plot: PlotState }) {
  const studio = useStudio();
  const [search, setSearch] = useState("");
  const groups = SignalRows.groups(props.summary.signals, props.plot, search);
  return (
    <nav className="signals" aria-label="Signals">
      <input
        placeholder="Search signals"
        aria-label="Search signals"
        value={search}
        onChange={(event) => {
          setSearch(event.target.value);
        }}
      />
      {groups.map((group) => (
        <section key={group.title}>
          <h3>{group.title}</h3>
          {group.rows.map((row) => (
            <button
              key={`${row.signal.kind} ${row.signal.name}`}
              type="button"
              className="signal"
              aria-pressed={row.colour !== undefined}
              onClick={() => {
                studio.results.toggle(Curves.of(row.signal));
              }}
            >
              <span className={row.colour === undefined ? "swatch off" : `swatch trace-${String(row.colour % 6)}`} />
              <span className="name">{row.signal.name}</span>
              <span className="unit">{row.signal.unit}</span>
            </button>
          ))}
        </section>
      ))}
    </nav>
  );
}
