import { Plus } from "lucide-react";
import { useEffect, useRef } from "react";

import { useStudio } from "../hooks/useStudio";
import { useTab } from "../hooks/useTab";
import { useTableFile } from "../hooks/useTableFile";
import type { ParamSpec } from "../model/Catalog";
import { ParamGrid, type TableKind } from "../model/ParamGrid";
import { ParamList } from "../model/ParamList";
import { TableEntry, type Cell } from "../model/TableEntry";
import type { Tabled } from "../model/Tabled";
import { FieldLabel } from "./FieldLabel";
import { GridPicture } from "./GridPicture";
import { GridRows } from "./GridRows";
import { HeldEntries } from "./HeldEntries";
import { Said } from "./Said";

/** The field of a param that is a table: its grid, its picture, and the file it may come from. */
export function GridField(props: {
  param: ParamSpec;
  kind: TableKind;
  table: Tabled;
  value: string;
  commit: (value: string) => void;
  /** The identity of the component whose param this is. */
  owner: string;
}) {
  const { param, kind, table, value, owner } = props;
  const studio = useStudio();
  const tab = useTab();
  const read = useTableFile(table.model, param.name, value);
  const filed = value.startsWith("file:");
  const grid = ParamGrid.shown(kind, filed ? (read !== undefined && "grid" in read ? read.grid : "") : value, table);
  const faults = filed ? [] : grid.faults(table.rules, table.context);
  const label = ParamList.label(param);
  const owned = { component: owner, model: table.model, param: param.name, label: param.title };
  const held = TableEntry.of(tab, owned);
  const told = tab?.told[TableEntry.prefix(owned)];
  const how = filed ? (read !== undefined && "read" in read ? read.read : "") : told?.value === value ? told.read : "";
  const edit = (changed: ParamGrid) => {
    props.commit(changed.written());
  };
  const inputs = table.rules.truth === undefined ? undefined : (table.context.setting(table.rules.truth) ?? 0);
  // The grid as it now is: what the core answers goes on top of the edits made while it read.
  const latest = useRef(grid);
  useEffect(() => {
    latest.current = grid;
  });
  // Rows that are gone, as those of a truth table with an input less, take with them what was typed there.
  const { length } = grid.rows;
  useEffect(() => {
    if (!filed) {
      studio.entries.within({ component: owner, model: table.model, param: param.name, label: param.title }, length);
    }
  }, [studio, owner, table.model, param.name, param.title, filed, length]);
  const landing = (cell: Cell) => (rows: readonly (readonly string[])[]) => {
    if (rows.length > 0) {
      const now = latest.current;
      latest.current =
        inputs === undefined ? now.pasted(cell.row, cell.column, rows) : now.pastedTruth(cell.row, inputs, rows);
      edit(latest.current);
    }
    return latest.current.written();
  };
  const cellAt = (row: number, column: number): Cell => {
    const title = grid.titles(table.rules)[column] ?? String(column + 1);
    return { row, column, called: `row ${grid.rowTitle(row, table.rules)}, ${title}` };
  };
  // What is typed in a cell and what is pasted there are read by the core, as a file is.
  const enter = (row: number, column: number, text: string, typed: boolean) => {
    const cell = cellAt(row, kind === "numbers" || kind === "words" ? 0 : column);
    void studio.entries.enter(owned, cell, { column: cell.column, inputs, typed }, text, landing(cell));
  };
  const take = async (name: string, text: string, reading?: string) => {
    await studio.entries.take(owned, name, text, props.commit, reading);
  };
  return (
    <div className="field grid-field" role="group" aria-label={label} title={param.description}>
      <FieldLabel label={label} code={ParamList.code(param)} />
      {filed ? <small>{value.slice("file:".length, value.lastIndexOf("#"))}</small> : null}
      {read !== undefined && "fault" in read ? (
        <em>
          <Said words={read.fault} />
        </em>
      ) : null}
      {how === "" ? null : <small className="note">{`Read as ${how}.`}</small>}
      {read !== undefined && "changed" in read && read.changed ? (
        <small className="note">Changed since it was chosen: a run takes what it holds now.</small>
      ) : null}
      <GridRows
        label={label}
        grid={grid}
        table={table}
        faults={faults}
        locked={filed}
        held={held.map(([, entry]) => entry)}
        enter={enter}
        forget={(row, column) => {
          studio.entries.drop(owned, row, column);
        }}
        edit={(changed) => {
          studio.entries.clear(owned);
          edit(changed);
        }}
      />
      {faults
        .filter((fault) => fault.column === undefined)
        .slice(0, 5)
        .map((fault) => (
          <em key={`${String(fault.row)} ${fault.said}`}>
            {fault.row === undefined ? fault.said : `row ${String(fault.row + 1)}: ${fault.said}`}
          </em>
        ))}
      {grid.remarks(table.rules).map((remark) => (
        <small key={remark} className="note">
          {remark}
        </small>
      ))}
      <div className="grid-tools">
        {filed || kind === "bits" ? null : (
          <button
            type="button"
            onClick={() => {
              studio.entries.clear(owned);
              edit(grid.added(table.rules));
            }}
          >
            <Plus size={13} aria-hidden="true" />
            Row
          </button>
        )}
        {filed && read !== undefined && "grid" in read ? (
          <button
            type="button"
            onClick={() => {
              studio.entries.clear(owned);
              props.commit(read.grid);
            }}
          >
            Edit here
          </button>
        ) : null}
        {kind === "bits" || table.rules.states ? null : (
          <label className="file-button">
            From a file
            <input
              type="file"
              accept=".csv,.tsv,.txt,.dat,.hex"
              aria-label={`${label} from a file`}
              onChange={(event) => {
                const [file] = event.target.files ?? [];
                event.target.value = "";
                if (file !== undefined) {
                  void file.text().then((text) => take(file.name, text));
                }
              }}
            />
          </label>
        )}
      </div>
      <HeldEntries
        held={held}
        choose={(entry, reading) => {
          const { cell, file } = entry;
          if (file !== undefined) {
            void take(file.name, file.text, reading.id);
          } else if (cell !== undefined) {
            const place = { column: cell.column, inputs, typed: entry.typed !== undefined };
            studio.entries.settle(owned, cell, place, reading, landing(cell));
          }
        }}
        forget={({ cell }) => {
          studio.entries.drop(owned, cell?.row, cell?.column);
        }}
      />
      {table.rules.picture === undefined ? null : (
        <GridPicture picture={table.rules.picture} rows={grid.rows} between={table.between} />
      )}
    </div>
  );
}
