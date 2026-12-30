import { FastWords } from "../../model/FastWords";
import { X } from "lucide-react";

import { useValues } from "../../hooks/usePlot";
import { Plot, type Marker } from "../../model/Plot";
import type { Frame } from "../../model/PlotLayout";
import { CursorFacts } from "../../model/Readings";
import type { ResultSummary } from "../../model/ResultAnswers";
import { Readouts } from "../../model/Readouts";
import { useChange } from "../../hooks/useCard";

/** One marker: its name, which may be typed, its place and the value of its curve there. */
export function MarkerRow(props: { summary: ResultSummary; frames: readonly Frame[]; marker: Marker }) {
  const change = useChange();
  const { marker, frames, summary } = props;
  const values = useValues(summary, frames, marker.at);
  return (
    <div className="marker-row">
      <input
        className="words"
        aria-label={`Name of ${marker.name}`}
        defaultValue={marker.name}
        onBlur={(event) => {
          const next = event.target.value.trim();
          if (next !== "") {
            change((current) => Plot.renamed(current, marker.name, next));
          }
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.currentTarget.blur();
          }
        }}
      />
      <span className="mono">{CursorFacts.written(marker.at, summary.scale?.unit ?? "")}</span>
      <span className="mono" title={summary.fast === undefined ? undefined : FastWords.from(summary.fast)}>
        {Readouts.marked(marker, frames, values, summary.fast)}
      </span>
      <button
        type="button"
        className="tool icon"
        aria-label={`Remove ${marker.name}`}
        onClick={() => {
          change((current) => Plot.unmarked(current, marker.name));
        }}
      >
        <X size={12} />
      </button>
    </div>
  );
}
