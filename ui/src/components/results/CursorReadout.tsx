import { EdgeSteps } from "./EdgeSteps";
import { InstantChanges } from "./InstantChanges";
import { MarkerRow } from "./MarkerRow";
import type { PlotState } from "../../model/Plot";
import type { Frame } from "../../model/PlotLayout";
import { CursorFacts } from "../../model/Readings";
import type { ResultSummary } from "../../model/ResultAnswers";
import { Readouts } from "../../model/Readouts";
import { MeasurePanel } from "../measure/MeasurePanel";

/** What the cursors and markers of a plot read. */
export function CursorReadout(props: {
  summary: ResultSummary;
  plot: PlotState;
  frames: readonly Frame[];
  atA: ReadonlyMap<number, number>;
  atB: ReadonlyMap<number, number>;
}) {
  const { summary, plot } = props;
  // The column is there before the first cursor, so that the plot keeps its width and the pointer its place.
  if (plot.a === undefined && plot.b === undefined && plot.markers.length === 0) {
    return (
      <aside className="readout" aria-label="Cursors">
        <p className="hint">A and B over the plot put a cursor, M a marker.</p>
        <MeasurePanel summary={summary} plot={plot} />
      </aside>
    );
  }
  const unit = summary.scale?.unit ?? "";
  const readings = Readouts.curves(plot, props.frames, props.atA, props.atB);
  return (
    <aside className="readout" aria-label="Cursors">
      <table>
        <thead>
          <tr>
            <th />
            <th>A {plot.a === undefined ? "" : CursorFacts.written(plot.a.at, unit)}</th>
            <th>B {plot.b === undefined ? "" : CursorFacts.written(plot.b.at, unit)}</th>
          </tr>
        </thead>
        <tbody>
          {readings.map((reading) => (
            <tr key={reading.key}>
              <th>
                <span className={`swatch trace-${String(reading.colour % 6)}`} />
                <span className="curve-name" title={reading.name}>
                  {reading.name}
                </span>
              </th>
              <td className={reading.holdsA ? "held" : ""} title={CursorFacts.read(reading.a, reading)}>
                {CursorFacts.short(CursorFacts.read(reading.a, reading), reading)}
              </td>
              <td className={reading.holdsB ? "held" : ""} title={CursorFacts.read(reading.b, reading)}>
                {CursorFacts.short(CursorFacts.read(reading.b, reading), reading)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <EdgeSteps plot={plot} frames={props.frames} />
      <InstantChanges summary={summary} plot={plot} frames={props.frames} />
      <dl>
        {CursorFacts.between(plot.a?.at, plot.b?.at, unit, readings).map((fact) => (
          <div key={fact.name}>
            <dt>{fact.name}</dt>
            <dd>{fact.text}</dd>
          </div>
        ))}
      </dl>
      {plot.markers.map((marker) => (
        <MarkerRow key={marker.name} summary={summary} frames={props.frames} marker={marker} />
      ))}
      <MeasurePanel summary={summary} plot={plot} />
    </aside>
  );
}
