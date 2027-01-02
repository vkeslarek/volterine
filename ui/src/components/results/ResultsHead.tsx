import { Maximize2, Minimize2, X } from "lucide-react";

import { useStudio, useView } from "../../hooks/useStudio";
import { RunWords } from "../../model/RunWords";
import { Results } from "../../model/Results";
import type { Drawn } from "../../model/State";
import { BarButton } from "../BarButton";
import { FastBadge } from "./FastBadge";
import { ResultTabs } from "./ResultTabs";
import { RunClock } from "./RunClock";
import { ResultNotes, StaleNote } from "./ResultNotes";
import { RunSlot } from "./RunSlot";
import { RunState } from "./RunState";
import { States } from "../../model/State";

/** The top line: the analyses, what the one in view holds, the run and its notes, and the buttons of the area. */
export function ResultsHead(props: { tab: Drawn }) {
  const studio = useStudio();
  const full = useView((state) => state.results.full);
  const quiet = useView((state) => RunWords.quietly(States.run(state)));
  const { tab } = props;
  const { instrument, live } = tab.results;
  const summary = instrument ? live : Results.shown(tab);
  return (
    <header className="results-head">
      <ResultTabs tab={tab} />
      <span className="results-about mono">
        {summary === undefined || instrument ? "" : RunWords.about(summary, !quiet)}
      </span>
      {summary?.fast === undefined ? null : <FastBadge key={summary.run} summary={summary} mark={summary.fast} />}
      <RunClock />
      <RunState />
      {instrument ? (
        <>
          {/* A live run that failed says how and why, also when the project is opened again. */}
          {live?.state === "failed" ? <ResultNotes summary={live} /> : <StaleNote summary={live} />}
          <span className="spring" />
        </>
      ) : (
        <>
          <ResultNotes summary={summary} />
          <RunSlot summary={summary} />
        </>
      )}
      <BarButton
        icon={full ? Minimize2 : Maximize2}
        hint={full ? "Back under the sheet (F4)" : "Whole window (F4)"}
        act={() => {
          studio.results.toggleFull();
        }}
      />
      <BarButton
        icon={X}
        hint="Close the results (Shift+F4)"
        act={() => {
          studio.results.toggleOpen();
        }}
      />
    </header>
  );
}
