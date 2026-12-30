import { Activity, ChartColumn, ChartLine, ChartScatter, Plus, Radar, Redo2, Undo2 } from "lucide-react";
import { useState } from "react";

import { useStudio } from "../../hooks/useStudio";
import { Board, type PlotKind } from "../../model/Board";
import type { ResultsView } from "../../model/State";
import { BarButton } from "../BarButton";

/** The kinds a plot is added as. */
const KINDS = [
  { kind: "curves", label: "Curves", icon: ChartLine },
  { kind: "histogram", label: "Histogram", icon: ChartColumn },
  { kind: "scatter", label: "Scatter", icon: ChartScatter },
  { kind: "reflection", label: "Smith chart", icon: Radar },
  { kind: "scope", label: "Scope", icon: Activity },
] as const;

/** Adding a plot to the board, and the undo of what is done to the plots. */
export function BoardTools(props: { results: ResultsView }) {
  const studio = useStudio();
  const [open, setOpen] = useState(false);
  const { board, shown } = props.results;
  const add = (kind: PlotKind) => {
    studio.results.add(kind);
    setOpen(false);
  };
  return (
    <>
      <BarButton
        icon={Undo2}
        hint="Undo on the board"
        off={board.past.length === 0}
        act={() => {
          studio.results.arrange((held) => Board.undone(held));
        }}
      />
      <BarButton
        icon={Redo2}
        hint="Redo on the board"
        off={board.future.length === 0}
        act={() => {
          studio.results.arrange((held) => Board.undone(held, true));
        }}
      />
      <BarButton
        icon={Plus}
        label="Add plot"
        on={open}
        act={() => {
          setOpen(!open);
        }}
      />
      {open ? (
        <span className="segmented" role="group" aria-label="Kind of the new plot">
          {KINDS.filter((each) => each.kind !== "reflection" || shown === "sp").map((each) => (
            <BarButton
              key={each.kind}
              icon={each.icon}
              label={each.label}
              act={() => {
                add(each.kind);
              }}
            />
          ))}
        </span>
      ) : null}
    </>
  );
}
