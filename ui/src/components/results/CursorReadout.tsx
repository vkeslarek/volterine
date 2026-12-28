import { X } from "lucide-react";

import { useStudio } from "../../hooks/useStudio";
import { Plot, type PlotState } from "../../model/Plot";
import type { Frame } from "../../model/PlotLayout";
import { CursorFacts } from "../../model/Readings";
import type { ResultSummary } from "../../model/ResultAnswers";
import { Readouts } from "../../model/Readouts";

/** What the cursors and markers of a plot read. */
export function CursorReadout(props: {
  summary: ResultSummary;
  plot: PlotState;
  frames: readonly Frame[];
  atA: ReadonlyMap<number, number>;
  atB: ReadonlyMap<number, number>;
}) {
  const studio = useStudio();
  const { summary, plot } = props;
  if (plot.a === undefined && plot.b === undefined && plot.markers.length === 0) {
    return null;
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
            <tr key={`${reading.name} ${reading.unit}`}>
              <th>
                <span className={`swatch trace-${String(reading.colour % 6)}`} />
                {reading.name}
              </th>
              <td className={reading.holdsA ? "held" : ""}>{CursorFacts.written(reading.a, reading.unit)}</td>
              <td className={reading.holdsB ? "held" : ""}>{CursorFacts.written(reading.b, reading.unit)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl>
        {CursorFacts.between(plot.a?.at, plot.b?.at, unit, readings).map((fact) => (
          <div key={fact.name}>
            <dt>{fact.name}</dt>
            <dd>{fact.text}</dd>
          </div>
        ))}
      </dl>
      {plot.markers.map((marker) => (
        <div key={marker.name} className="marker-row">
          <input
            aria-label={`Name of ${marker.name}`}
            defaultValue={marker.name}
            onBlur={(event) => {
              const next = event.target.value.trim();
              if (next !== "") {
                studio.results.change((current) => Plot.renamed(current, marker.name, next));
              }
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.currentTarget.blur();
              }
            }}
          />
          <span className="mono">{CursorFacts.written(marker.at, unit)}</span>
          <button
            type="button"
            className="tool"
            aria-label={`Remove ${marker.name}`}
            onClick={() => {
              studio.results.change((current) => Plot.unmarked(current, marker.name));
            }}
          >
            <X size={12} />
          </button>
        </div>
      ))}
    </aside>
  );
}
