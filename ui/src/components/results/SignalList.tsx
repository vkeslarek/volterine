import { useState } from "react";

import { useStudio, useView } from "../../hooks/useStudio";
import { useSubjects } from "../../hooks/useSubjects";
import { Curves } from "../../model/Curve";
import type { PlotState } from "../../model/Plot";
import type { ResultSummary } from "../../model/ResultAnswers";
import { SignalRows } from "../../model/SignalRows";
import { States } from "../../model/State";

/** Every signal the run recorded: a press puts its curve in the plot or takes it out. */
export function SignalList(props: { summary: ResultSummary; plot: PlotState }) {
  const studio = useStudio();
  const [search, setSearch] = useState("");
  const subjects = useSubjects();
  const design = useView((state) => States.active(state)?.design);
  const listed = design === undefined ? [] : SignalRows.listed(props.summary.signals, design, subjects);
  const groups = SignalRows.groups(listed, props.plot, search);
  return (
    <nav className="signals" aria-label="Signals">
      <input
        className="words"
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
              key={Curves.key(row.choice)}
              type="button"
              className="signal"
              aria-pressed={row.colour !== undefined}
              onClick={() => {
                studio.results.toggle(row.choice);
              }}
            >
              <span className={row.colour === undefined ? "swatch off" : `swatch trace-${String(row.colour % 6)}`} />
              <span className="name">{row.name}</span>
              <span className="unit">{row.signal.unit}</span>
            </button>
          ))}
        </section>
      ))}
    </nav>
  );
}
