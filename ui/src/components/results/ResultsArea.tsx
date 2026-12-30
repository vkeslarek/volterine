import { useState } from "react";

import { ExportPlace } from "../../hooks/useExportPlace";
import { useStudio, useView } from "../../hooks/useStudio";
import { useTab } from "../../hooks/useTab";
import { Plot } from "../../model/Plot";
import { PlotLayout } from "../../model/PlotLayout";
import { Results } from "../../model/Results";
import { LiveScope } from "../scope/LiveScope";
import { BoardGrid } from "./BoardGrid";
import { ClosedLine } from "./ClosedLine";
import { Divider } from "./Divider";
import { NoResult } from "./NoResult";
import { OperatingPoint } from "./OperatingPoint";
import { PoleZeroMap } from "./PoleZeroMap";
import { ResultsHead } from "./ResultsHead";
import { RunFaults } from "./RunState";
import { SignalList } from "./SignalList";
import { TablePanel } from "./TablePanel";
import { ToolRow } from "./ToolRow";

/** The results under the sheet, or over the whole window. */
export function ResultsArea() {
  const studio = useStudio();
  const area = useView((state) => state.results);
  const tab = useTab();
  const visible = useView((state) => Results.visible(state));
  const [exports, setExports] = useState<HTMLElement | null>(null);
  if (!visible || tab === undefined) {
    return null;
  }
  const { instrument } = tab.results;
  const summary = instrument ? undefined : Results.shown(tab);
  const readable = summary !== undefined && summary.gone === undefined;
  const op = summary?.analysis === "op";
  // The board stands for every analysis that has curves, and over the whole window for all the plots it holds.
  const boarded =
    !instrument &&
    !op &&
    (tab.results.board.cards.some((card) => area.full || card.analysis === summary?.analysis) ||
      (summary?.signals.length ?? 0) > 0);
  return (
    <section
      className="results"
      aria-label="Results"
      style={{ ...PlotLayout.rows(), ...(area.full ? {} : { height: area.height }) }}
      onPointerDown={() => {
        studio.store.set({ menu: undefined });
      }}
    >
      {area.full ? null : <Divider />}
      <ResultsHead tab={tab} />
      <ClosedLine said={tab.results.closed} />
      {readable && !op && summary.signals.length > 0 ? <ToolRow tab={tab} holds={setExports} /> : null}
      <RunFaults alone={!instrument && !readable && !boarded} />
      {instrument ? <LiveScope key={tab.directory} tab={tab} /> : null}
      {summary === undefined && !instrument ? <NoResult /> : null}
      {readable && summary.analysis === "op" ? <OperatingPoint summary={summary} /> : null}
      {boarded || (readable && !op) ? (
        <div className="results-body">
          {readable && summary.signals.length > 0 ? (
            <SignalList summary={summary} plot={Results.plot(tab) ?? Plot.of([])} />
          ) : null}
          {boarded ? (
            <ExportPlace.Provider value={exports}>
              <BoardGrid key={tab.directory} tab={tab} />
            </ExportPlace.Provider>
          ) : null}
          {readable && summary.analysis === "pz" && summary.table !== undefined ? (
            <PoleZeroMap table={summary.table} />
          ) : null}
          {readable && summary.table !== undefined ? (
            <TablePanel table={summary.table} name={summary.analysis} />
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
