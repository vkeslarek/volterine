import { ChartColumn, ChartLine, ChartScatter, Plus, Radar, Redo2, Undo2 } from "lucide-react";
import { useState } from "react";

import { useDismiss } from "../../hooks/useDismiss";
import { useOpening } from "../../hooks/useOpening";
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
] as const;

/** The kinds a plot is added as, under the button that asked. */
function KindMenu(props: { reflections: boolean; add: (kind: PlotKind) => void }) {
  const { panel, style } = useOpening(true);
  return (
    <div className="popover menu" ref={panel} style={style}>
      <ul role="menu" aria-label="Kind of the new plot">
        {KINDS.filter((each) => each.kind !== "reflection" || props.reflections).map(({ kind, label, icon: Icon }) => (
          <li key={kind} role="none">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                props.add(kind);
              }}
            >
              <span>{label}</span>
              <Icon size={14} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Adding a plot to the board, and the undo of what is done to the plots. */
export function BoardTools(props: { results: ResultsView }) {
  const studio = useStudio();
  const [open, setOpen] = useState(false);
  const { board, shown } = props.results;
  const held = useDismiss<HTMLSpanElement>(open, () => {
    setOpen(false);
  });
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
      <span className="add-plot" ref={held}>
        <BarButton
          icon={Plus}
          label="Add plot"
          on={open}
          act={() => {
            setOpen(!open);
          }}
        />
        {open ? <KindMenu reflections={shown === "sp"} add={add} /> : null}
      </span>
    </>
  );
}
