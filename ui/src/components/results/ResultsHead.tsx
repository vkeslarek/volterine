import { Maximize2, Minimize2, MoveVertical, Scan, Table2, X } from "lucide-react";

import { useStudio, useView } from "../../hooks/useStudio";
import { Plot } from "../../model/Plot";
import { ANALYSIS_TITLES, RunWords } from "../../model/RunWords";
import { Results } from "../../model/Results";
import type { Tab } from "../../model/State";
import { BarButton } from "../BarButton";
import { BoardTools } from "./BoardTools";
import { ResultSigns } from "./ResultSigns";

/** The tabs of the analyses, what the one in view holds, and the buttons of the area. */
export function ResultsHead(props: { tab: Tab }) {
  const studio = useStudio();
  const full = useView((state) => state.results.full);
  const done = useView((state) =>
    state.run?.directory === state.active && RunWords.quiet(state.run) ? RunWords.state(state.run) : undefined,
  );
  const { tab } = props;
  const summary = Results.shown(tab);
  const plot = Results.plot(tab);
  const plots = summary !== undefined && summary.analysis !== "op" && summary.signals.length > 0;
  return (
    <header className="results-head">
      <div className="segmented" role="tablist" aria-label="Results by analysis">
        {tab.results.list.map((each) => (
          <button
            key={each.analysis}
            type="button"
            role="tab"
            aria-selected={each.analysis === tab.results.shown}
            onClick={() => {
              studio.results.show(each.analysis);
            }}
          >
            {ANALYSIS_TITLES[each.analysis]}
          </button>
        ))}
      </div>
      <span className="results-about mono">
        {summary === undefined ? "" : RunWords.about(summary, done === undefined)}
      </span>
      {done === undefined ? null : (
        <span className={done.startsWith("Done") ? "run-state done" : "run-state"} role="status">
          {done}
        </span>
      )}
      {summary === undefined ? null : <ResultSigns summary={summary} />}
      <span className="spring" />
      {plots ? (
        <>
          <BoardTools results={tab.results} />
          <BarButton
            icon={Table2}
            label="Table"
            on={plot?.table ?? false}
            act={() => {
              studio.results.change((current) => ({ ...current, table: !current.table }));
            }}
          />
          <BarButton
            icon={Scan}
            label="Fit"
            hint="F over the plot"
            act={() => {
              studio.results.change((current) => Plot.fitted(current));
            }}
          />
          <BarButton
            icon={MoveVertical}
            label="Fit height"
            hint="the height to what shows now"
            act={() => {
              studio.results.change((current) => Plot.heightFitted(current));
            }}
          />
        </>
      ) : null}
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
