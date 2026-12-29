import { X } from "lucide-react";

import type { GridFault, ParamGrid } from "../model/ParamGrid";
import type { Tabled } from "../model/Tabled";
import { GridCell } from "./GridCell";

/** The rows of a grid. A truth table shows the inputs of each row beside its output. */
export function GridRows(props: {
  label: string;
  grid: ParamGrid;
  table: Tabled;
  faults: readonly GridFault[];
  locked: boolean;
  edit: (grid: ParamGrid) => void;
}) {
  const { grid, table, faults, locked } = props;
  const { rules } = table;
  const inputs = rules.truth === undefined ? undefined : (table.context.setting(rules.truth) ?? 0);
  const titles = grid.titles(rules);
  const marked = (row: number, column: number) =>
    faults.find((fault) => fault.row === row && fault.column === column)?.said;
  return (
    <div className="grid-scroll">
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
          {grid.rows.map((cells, row) => (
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
                    fault={marked(row, column)}
                    commit={(text) => {
                      props.edit(grid.with(row, column, text));
                    }}
                    paste={(text) => {
                      props.edit(
                        inputs === undefined ? grid.pasted(row, column, text) : grid.pastedTruth(row, inputs, text),
                      );
                    }}
                  />
                ),
              )}
              {locked || inputs !== undefined ? null : (
                <td>
                  <button
                    type="button"
                    className="drop-row"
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
          ))}
        </tbody>
      </table>
    </div>
  );
}
