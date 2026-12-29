import { PanelLeft, PanelRight, PenLine, Ruler, X } from "lucide-react";
import { useState } from "react";

import { useFunctions, useTarget } from "../../hooks/useComputed";
import { Board, CARRIED } from "../../model/Board";
import { Computed } from "../../model/Computed";
import { Curves } from "../../model/Curve";
import type { LegendEntry } from "../../model/Legend";
import { Plot, type PlotState } from "../../model/Plot";
import type { ResultSummary } from "../../model/ResultAnswers";
import type { Side } from "../../plot/Picture";
import { ExpressionField } from "./ExpressionField";
import { MeasurePicker } from "./MeasurePicker";
import { useCard, useChange } from "../../hooks/useCard";
import { useStudio } from "../../hooks/useStudio";
import { LevelTools } from "./LevelTools";

/** One curve of the legend: its name, a button that measures it, one that writes it anew and one that takes it out. */
export function LegendEntryView(props: {
  summary: ResultSummary;
  plot: PlotState;
  entry: LegendEntry;
  side: Side | undefined;
}) {
  const change = useChange();
  const studio = useStudio();
  const card = useCard();
  const { summary, plot, entry } = props;
  const [open, setOpen] = useState<"measure" | "edit" | undefined>(undefined);
  const functions = useFunctions();
  const target = useTarget(summary);
  const { curve, name } = entry;
  const close = () => {
    setOpen(undefined);
  };
  const toggle = (which: "measure" | "edit") => {
    setOpen(open === which ? undefined : which);
  };
  return (
    <li
      className={entry.missing === undefined ? "" : "missing"}
      draggable
      onDragStart={(event) => {
        event.dataTransfer.setData(CARRIED, Board.carrying(card, curve));
      }}
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes(CARRIED)) {
          event.preventDefault();
        }
      }}
      onDrop={(event) => {
        const held = event.dataTransfer.getData(CARRIED);
        // A curve dropped on one of the plot stands before it; a drop on the plot itself is the card's.
        if (held !== "" && entry.signal?.bits !== undefined) {
          event.preventDefault();
          event.stopPropagation();
          studio.results.arrange((board) => Board.dropped(board, held, card, curve));
        }
      }}
    >
      <span className={entry.family === undefined ? `swatch trace-${String(curve.colour % 6)}` : "swatch family"} />
      <span>{name}</span>
      {props.side === undefined ? null : (
        <span className="side" title={`Read on the ${props.side} axis`}>
          {props.side === "left" ? <PanelLeft size={12} /> : <PanelRight size={12} />}
        </span>
      )}
      {entry.missing === undefined ? null : <em>{entry.missing}</em>}
      {entry.signal?.bits === undefined ? null : <LevelTools curve={curve} name={name} signal={entry.signal} />}
      {entry.signal === undefined ? null : (
        <button
          type="button"
          className="tool"
          aria-label={`Measure the curve ${name}`}
          title="Measure this curve"
          onClick={() => {
            toggle("measure");
          }}
        >
          <Ruler size={12} />
        </button>
      )}
      {open === "measure" ? (
        <MeasurePicker plot={plot} curve={curve} functions={Computed.measurements(functions, summary)} done={close} />
      ) : null}
      {curve.subject.kind === "expression" ? (
        <button
          type="button"
          className="tool"
          aria-label={`Edit ${name}`}
          onClick={() => {
            toggle("edit");
          }}
        >
          <PenLine size={12} />
        </button>
      ) : null}
      {open === "edit" ? (
        <ExpressionField
          label="Expression"
          wanted="curve"
          functions={functions}
          target={target}
          initial={name}
          accept={(text) => {
            change((current) => Plot.rewritten(current, curve, Curves.computed(text)));
            close();
          }}
        />
      ) : null}
      <button
        type="button"
        className="tool"
        aria-label={`Remove ${name}`}
        onClick={() => {
          change((current) =>
            (entry.family?.curves ?? [curve]).reduce((left, each) => Plot.removed(left, each), current),
          );
        }}
      >
        <X size={12} />
      </button>
    </li>
  );
}
