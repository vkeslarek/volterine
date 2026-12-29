import { Plus } from "lucide-react";
import { useEffect, useRef } from "react";

import { useStudio, useView } from "../hooks/useStudio";
import { useTableFile } from "../hooks/useTableFile";
import type { ParamSpec } from "../model/Catalog";
import { ParamGrid, type TableKind } from "../model/ParamGrid";
import { ParamList } from "../model/ParamList";
import type { Tabled } from "../model/Tabled";
import { FieldLabel } from "./FieldLabel";
import { GridPicture } from "./GridPicture";
import { GridRows } from "./GridRows";
import { HeldEntries } from "./HeldEntries";

/** The field of a param that is a table: its grid, its picture, and the file it may come from. */
export function GridField(props: {
  param: ParamSpec;
  kind: TableKind;
  table: Tabled;
  value: string;
  commit: (value: string) => void;
  /** The component whose param this is. */
  owner: string;
}) {
  const { param, kind, table, value, owner } = props;
  const studio = useStudio();
  const all = useView((state) => state.held);
  const read = useTableFile(table.model, param.name, value);
  const filed = value.startsWith("file:");
  const grid = ParamGrid.shown(kind, filed ? (read !== undefined && "grid" in read ? read.grid : "") : value, table);
  const faults = filed ? [] : grid.faults(table.rules, table.context);
  const label = ParamList.label(param);
  const owned = { component: owner, model: table.model, param: param.name };
  const prefix = studio.entries.prefix(owned);
  const held = Object.entries(all).filter(([key]) => key.startsWith(prefix));
  const edit = (changed: ParamGrid) => {
    props.commit(changed.written());
  };
  const inputs = table.rules.truth === undefined ? undefined : (table.context.setting(table.rules.truth) ?? 0);
  // The grid as it now is: what the core answers goes on top of the edits made while it read.
  const latest = useRef(grid);
  useEffect(() => {
    latest.current = grid;
  });
  const land = (row: number, column: number, rows: readonly (readonly string[])[]) => {
    if (rows.length > 0) {
      const now = latest.current;
      latest.current = inputs === undefined ? now.pasted(row, column, rows) : now.pastedTruth(row, inputs, rows);
      edit(latest.current);
    }
  };
  // What is typed in a cell and what is pasted there are read by the core, as a file is.
  const enter = (row: number, column: number, text: string, typed: boolean) => {
    const at = kind === "numbers" || kind === "words" ? 0 : column;
    void studio.entries.enter(owned, row, { column: at, inputs, typed }, text, (rows) => {
      land(row, at, rows);
    });
  };
  const take = async (name: string, text: string, reading?: string) => {
    await studio.entries.take(owned, name, text, props.commit, reading);
  };
  return (
    <div className="field grid-field" role="group" aria-label={label} title={param.description}>
      <FieldLabel label={label} code={ParamList.code(param)} />
      {filed ? <small>{value.slice("file:".length, value.lastIndexOf("#"))}</small> : null}
      {read !== undefined && "fault" in read ? <em>{read.fault}</em> : null}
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
          studio.entries.drop(`${prefix}${String(row)} ${String(column)}`);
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
        choose={(key, entry, reading) => {
          if (entry.file !== undefined) {
            void take(entry.file.name, entry.file.text, reading.id);
          } else if (entry.cell !== undefined) {
            studio.entries.drop(key);
            land(entry.cell.row, entry.cell.column, reading.rows);
          }
        }}
      />
      {table.rules.picture === undefined ? null : (
        <GridPicture picture={table.rules.picture} rows={grid.rows} between={table.between} />
      )}
    </div>
  );
}
