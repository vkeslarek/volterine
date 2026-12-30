import { Flag, Move, MoveVertical, Scan, SeparatorVertical, SquareDashedMousePointer, Table2 } from "lucide-react";

import { useStudio } from "../../hooks/useStudio";
import { Plot } from "../../model/Plot";
import { PlotTools, type PlotTool } from "../../model/PlotTool";
import { Results } from "../../model/Results";
import type { Drawn } from "../../model/State";
import { BarButton } from "../BarButton";
import { BoardTools } from "./BoardTools";

/** The picture of each tool; the two cursors are told apart by their letters. */
const PICTURES = {
  move: Move,
  zoom: SquareDashedMousePointer,
  a: SeparatorVertical,
  b: SeparatorVertical,
  marker: Flag,
} as const;
const LETTERS: Partial<Record<PlotTool, string>> = { a: "A", b: "B" };

/**
 * The row of pictures over the plots: what a drag or a click does, the whole run or the height of what shows, then the
 * board's plots, the table and the way out, which the plot in view puts in the place `holds` is given.
 */
export function ToolRow(props: { tab: Drawn; holds: (place: HTMLElement | null) => void }) {
  const studio = useStudio();
  const { tab, holds } = props;
  const shown = tab.results.shown;
  const held = (shown === undefined ? undefined : tab.results.tools[shown]) ?? PlotTools.START;
  const plot = Results.plot(tab);
  return (
    <div className="tool-row" role="toolbar" aria-label="Plot tools">
      {PlotTools.ALL.map(({ tool, label, hint }) => {
        const Picture = PICTURES[tool];
        return (
          <button
            key={tool}
            type="button"
            className={LETTERS[tool] === undefined ? "tool icon" : "tool"}
            aria-label={label}
            aria-pressed={held === tool}
            title={`${label} — ${hint}`}
            onClick={() => {
              studio.results.hold(tool);
            }}
          >
            <Picture size={15} />
            {LETTERS[tool] === undefined ? null : <b>{LETTERS[tool]}</b>}
          </button>
        );
      })}
      <span className="rule" />
      <BarButton
        icon={Scan}
        label="Fit"
        hint="F over the plot"
        act={() => {
          studio.results.change((current) => Plot.fitted(current));
        }}
      />
      <BarButton
        icon={MoveVertical}
        label="Fit height"
        hint="the height to what shows now"
        act={() => {
          studio.results.change((current) => Plot.heightFitted(current));
        }}
      />
      <span className="rule" />
      <BoardTools results={tab.results} />
      <BarButton
        icon={Table2}
        label="Table"
        on={plot?.table ?? false}
        act={() => {
          studio.results.change((current) => ({ ...current, table: !current.table }));
        }}
      />
      <span className="export-place" ref={holds} />
    </div>
  );
}
