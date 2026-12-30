import { PanelRightClose, PanelRightOpen, Ruler } from "lucide-react";
import { useState } from "react";

import { EdgeSteps } from "./EdgeSteps";
import { InstantChanges } from "./InstantChanges";
import { MarkerRow } from "./MarkerRow";
import type { PlotState } from "../../model/Plot";
import type { Frame } from "../../model/PlotLayout";
import { CursorFacts, type CurveReading } from "../../model/Readings";
import { FastWords } from "../../model/FastWords";
import type { ResultSummary } from "../../model/ResultAnswers";
import { Readouts } from "../../model/Readouts";
import { ReadingsPanel, type Folding } from "../../model/ReadingsPanel";
import { MeasureList } from "../measure/MeasureList";
import { MeasurePanel } from "../measure/MeasurePanel";

/** The readings of a plot: what its cursors and markers read and its measurements. Folded while it has none. */
export function CursorReadout(props: {
  summary: ResultSummary;
  plot: PlotState;
  frames: readonly Frame[];
  atA: ReadonlyMap<number, number>;
  atB: ReadonlyMap<number, number>;
}) {
  const { summary, plot } = props;
  const [chosen, setChosen] = useState<Folding | undefined>(undefined);
  const empty = ReadingsPanel.empty(plot);
  const folded = ReadingsPanel.folded(empty, chosen);
  const Fold = folded ? PanelRightOpen : PanelRightClose;
  const words = folded ? "Show the readings" : "Fold the readings";
  const fold = (
    <button
      type="button"
      className="tool fold icon"
      aria-label={words}
      aria-expanded={!folded}
      title={words}
      onClick={() => {
        setChosen({ empty, folded: !folded });
      }}
    >
      <Fold size={14} />
    </button>
  );
  if (folded) {
    return (
      <aside className="readout folded" aria-label="Readings">
        {fold}
        <button
          type="button"
          className="tool fold icon"
          aria-label="Measure"
          title="Measure"
          onClick={() => {
            setChosen({ empty, folded: false });
          }}
        >
          <Ruler size={14} />
        </button>
      </aside>
    );
  }
  const read = plot.a !== undefined || plot.b !== undefined || plot.markers.length > 0;
  const unit = summary.scale?.unit ?? "";
  const readings = Readouts.curves(plot, props.frames, props.atA, props.atB);
  // A logic level is read at an instant a fast run lands on: it is no number that was not checked.
  const about = (written: string, { level }: CurveReading) =>
    level === undefined ? FastWords.about(written, summary.fast) : written;
  const read_of = (value: number, reading: CurveReading) => {
    const written = CursorFacts.read(value, reading);
    const fast = reading.level === undefined ? summary.fast : undefined;
    return fast === undefined ? written : `${written}, ${FastWords.from(fast)}`;
  };
  return (
    <aside className="readout" aria-label="Readings">
      <header>
        <h3>Readings</h3>
        {plot.curves.length === 0 ? null : <MeasureList summary={summary} plot={plot} />}
        {fold}
      </header>
      {read ? (
        <>
          <table>
            <thead>
              <tr>
                <th />
                {plot.a === undefined ? null : <th>A {CursorFacts.written(plot.a.at, unit)}</th>}
                {plot.b === undefined ? null : <th>B {CursorFacts.written(plot.b.at, unit)}</th>}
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
                  {plot.a === undefined ? null : (
                    <td className={reading.holdsA ? "held" : ""} title={read_of(reading.a, reading)}>
                      {about(CursorFacts.short(CursorFacts.read(reading.a, reading), reading), reading)}
                    </td>
                  )}
                  {plot.b === undefined ? null : (
                    <td className={reading.holdsB ? "held" : ""} title={read_of(reading.b, reading)}>
                      {about(CursorFacts.short(CursorFacts.read(reading.b, reading), reading), reading)}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          <EdgeSteps plot={plot} frames={props.frames} />
          <InstantChanges summary={summary} plot={plot} frames={props.frames} />
          <dl>
            {CursorFacts.between(plot.a?.at, plot.b?.at, unit, readings, summary.fast).map((fact) => (
              <div key={fact.name}>
                <dt>{fact.name}</dt>
                <dd>{fact.text}</dd>
              </div>
            ))}
          </dl>
          {plot.markers.map((marker) => (
            <MarkerRow key={marker.name} summary={summary} frames={props.frames} marker={marker} />
          ))}
        </>
      ) : null}
      <MeasurePanel summary={summary} plot={plot} />
    </aside>
  );
}
