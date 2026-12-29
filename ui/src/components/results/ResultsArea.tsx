import { useStudio, useView } from "../../hooks/useStudio";
import { Results } from "../../model/Results";
import { States } from "../../model/State";
import { Divider } from "./Divider";
import { NoResult } from "./NoResult";
import { OperatingPoint } from "./OperatingPoint";
import { PlotView } from "./PlotView";
import { PoleZeroMap } from "./PoleZeroMap";
import { ReflectionChart } from "./ReflectionChart";
import { ResultNotes } from "./ResultNotes";
import { ResultsHead } from "./ResultsHead";
import { RunState } from "./RunState";
import { SignalList } from "./SignalList";
import { TablePanel } from "./TablePanel";
import { TableView } from "./TableView";

/** The results under the sheet, or over the whole window. */
export function ResultsArea() {
  const studio = useStudio();
  const area = useView((state) => state.results);
  const tab = useView((state) => States.active(state));
  const visible = useView((state) => Results.visible(state));
  if (!visible || tab === undefined) {
    return null;
  }
  const summary = Results.shown(tab);
  const plot = Results.plot(tab);
  const readable = summary !== undefined && summary.gone === undefined;
  return (
    <section
      className="results"
      aria-label="Results"
      style={area.full ? undefined : { height: area.height }}
      onPointerDown={() => {
        studio.store.set({ menu: undefined });
      }}
    >
      {area.full ? null : <Divider />}
      <ResultsHead tab={tab} />
      <RunState />
      {summary === undefined ? <NoResult /> : <ResultNotes summary={summary} />}
      {readable && summary.analysis === "op" ? <OperatingPoint summary={summary} /> : null}
      {readable && summary.analysis !== "op" ? (
        <div className="results-body">
          {plot === undefined ? null : (
            <>
              <SignalList summary={summary} plot={plot} />
              {summary.analysis === "sp" ? <ReflectionChart key={summary.run} summary={summary} /> : null}
              {plot.table ? (
                <TableView key={summary.run} summary={summary} plot={plot} />
              ) : (
                <PlotView key={`${tab.directory} ${summary.analysis}`} summary={summary} plot={plot} />
              )}
            </>
          )}
          {summary.analysis === "pz" && summary.table !== undefined ? <PoleZeroMap table={summary.table} /> : null}
          {summary.table === undefined ? null : <TablePanel table={summary.table} />}
        </div>
      ) : null}
    </section>
  );
}
