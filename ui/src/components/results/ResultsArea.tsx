import { useStudio, useView } from "../../hooks/useStudio";
import { Results } from "../../model/Results";
import { States } from "../../model/State";
import { Divider } from "./Divider";
import { OperatingPoint } from "./OperatingPoint";
import { PlotView } from "./PlotView";
import { ResultNotes } from "./ResultNotes";
import { ResultsHead } from "./ResultsHead";
import { RunState } from "./RunState";
import { SignalList } from "./SignalList";
import { TableView } from "./TableView";

/** The results under the sheet, or over the whole window. */
export function ResultsArea() {
  const studio = useStudio();
  const area = useView((state) => state.results);
  const tab = useView((state) => States.active(state));
  if (!area.open || tab === undefined) {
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
      {summary === undefined ? (
        <p className="hint results-empty">No result yet: press Ctrl+Enter, or Run in the bar above.</p>
      ) : (
        <ResultNotes summary={summary} />
      )}
      {readable && summary.analysis === "op" ? <OperatingPoint summary={summary} /> : null}
      {readable && summary.analysis !== "op" && plot !== undefined ? (
        <div className="results-body">
          <SignalList summary={summary} plot={plot} />
          {plot.table ? (
            <TableView key={summary.run} summary={summary} plot={plot} />
          ) : (
            <PlotView summary={summary} plot={plot} />
          )}
        </div>
      ) : null}
    </section>
  );
}
