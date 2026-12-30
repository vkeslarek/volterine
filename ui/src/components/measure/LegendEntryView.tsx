import { ArrowLeft, ArrowRight, PenLine, X } from "lucide-react";
import { useState } from "react";

import { useFunctions, useTarget } from "../../hooks/useComputed";
import { Board, CARRIED } from "../../model/Board";
import { Curves } from "../../model/Curve";
import type { LegendEntry } from "../../model/Legend";
import { Plot } from "../../model/Plot";
import type { ResultSummary } from "../../model/ResultAnswers";
import type { Side } from "../../plot/Picture";
import { ExpressionField } from "./ExpressionField";
import { useCard, useChange } from "../../hooks/useCard";
import { useStudio } from "../../hooks/useStudio";
import { LevelTools } from "./LevelTools";
import { Said } from "../Said";

/** One curve of the legend: its name, a button that writes it anew and one that takes it out. */
export function LegendEntryView(props: {
  summary: ResultSummary;
  entry: LegendEntry;
  side: Side | undefined;
  axis?: string | undefined;
}) {
  const change = useChange();
  const studio = useStudio();
  const card = useCard();
  const { summary, entry } = props;
  const [editing, setEditing] = useState(false);
  const functions = useFunctions();
  const target = useTarget(summary);
  const { curve, name } = entry;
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
        <i className="side" title={`Read on the ${props.side} axis`}>
          {props.side === "left" ? <ArrowLeft size={10} /> : null}
          {props.axis}
          {props.side === "right" ? <ArrowRight size={10} /> : null}
        </i>
      )}
      {entry.missing === undefined ? null : (
        <em>
          <Said words={entry.missing} />
        </em>
      )}
      {entry.signal?.bits === undefined ? null : <LevelTools curve={curve} name={name} signal={entry.signal} />}
      {curve.subject.kind === "expression" ? (
        <button
          type="button"
          className="tool icon"
          aria-label={`Edit ${name}`}
          onClick={() => {
            setEditing(!editing);
          }}
        >
          <PenLine size={12} />
        </button>
      ) : null}
      {editing ? (
        <ExpressionField
          label="Expression"
          wanted="curve"
          functions={functions}
          target={target}
          initial={name}
          accept={(text) => {
            change((current) => Plot.rewritten(current, curve, Curves.computed(text)));
            setEditing(false);
          }}
          close={() => {
            setEditing(false);
          }}
        />
      ) : null}
      <button
        type="button"
        className="tool icon"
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
