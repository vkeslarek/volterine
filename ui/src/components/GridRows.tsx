import { X } from "lucide-react";
import { useState } from "react";

import type { GridFault, ParamGrid } from "../model/ParamGrid";
import { RowWindow } from "../model/RowWindow";
import type { Held } from "../model/TableEntry";
import type { Tabled } from "../model/Tabled";
import { GridCell } from "./GridCell";

/** The rows of a grid, of a long one those in view. A truth table shows the inputs of each row beside its output. */
export function GridRows(props: {
  label: string;
  grid: ParamGrid;
  table: Tabled;
  faults: readonly GridFault[];
  locked: boolean;
  held: readonly Held[];
  enter: (row: number, column: number, text: string, typed: boolean) => void;
  forget: (row: number, column: number) => void;
  edit: (grid: ParamGrid) => void;
}) {
  const { grid, table, faults, locked } = props;
  const { rules } = table;
  const [top, setTop] = useState(0);
  const inputs = rules.truth === undefined ? undefined : (table.context.setting(rules.truth) ?? 0);
  const titles = grid.titles(rules);
  const marks = new Map(faults.map((fault) => [`${String(fault.row)} ${String(fault.column)}`, fault.said]));
  const shown = new RowWindow(grid.rows.length, top);
  const gap = (height: number) =>
    height === 0 ? null : (
      <tr aria-hidden="true" style={{ height }}>
        <td />
      </tr>
    );
  return (
    <div
      className="grid-scroll"
      onScroll={(event) => {
        setTop(event.currentTarget.scrollTop);
      }}
    >
      <table>
        <thead>
          <tr>
            <th>{grid.kind === "words" ? "Address" : ""}</th>
            {inputs === undefined ? null : <th>{grid.inputTitles(inputs)}</th>}
            {titles.map((title, column) => (
              <th key={`${String(column)} ${title}`}>{title}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {gap(shown.above)}
          {grid.rows.slice(shown.first, shown.end).map((cells, place) => {
            const row = shown.first + place;
            return (
              <tr key={String(row)}>
                <th>{grid.rowTitle(row, rules)}</th>
                {inputs === undefined ? null : <th>{grid.inputsOf(row, inputs)}</th>}
                {cells.map((cell, column) =>
                  locked ? (
                    <td key={String(column)}>{cell}</td>
                  ) : (
                    <GridCell
                      key={String(column)}
                      label={`${props.label}, row ${String(row + 1)}, ${titles[column] ?? String(column + 1)}`}
                      value={cell}
                      fault={marks.get(`${String(row)} ${String(column)}`)}
                      held={props.held.find((entry) => entry.cell?.row === row && entry.cell.column === column)}
                      enter={(text, typed) => {
                        props.enter(row, column, text, typed);
                      }}
                      forget={() => {
                        props.forget(row, column);
                      }}
                    />
                  ),
                )}
                {locked || inputs !== undefined ? null : (
                  <td>
                    <button
                      type="button"
                      className="drop-row icon"
                      aria-label={`Drop row ${String(row + 1)} of ${props.label}`}
                      onClick={() => {
                        props.edit(grid.dropped(row, rules));
                      }}
                    >
                      <X size={12} aria-hidden="true" />
                    </button>
                  </td>
                )}
              </tr>
            );
          })}
          {gap(shown.below)}
        </tbody>
      </table>
    </div>
  );
}
