import { Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { useStudio } from "../hooks/useStudio";
import { useTableFile } from "../hooks/useTableFile";
import type { ParamSpec } from "../model/Catalog";
import { ParamGrid, type TableKind } from "../model/ParamGrid";
import { ParamList } from "../model/ParamList";
import type { Tabled } from "../model/Tabled";
import { FieldLabel } from "./FieldLabel";
import { GridPicture } from "./GridPicture";
import { GridRows } from "./GridRows";

/** The field of a param that is a table: its grid, its picture, and the file it may come from. */
export function GridField(props: {
  param: ParamSpec;
  kind: TableKind;
  table: Tabled;
  value: string;
  commit: (value: string) => void;
}) {
  const { param, kind, table, value } = props;
  const studio = useStudio();
  const [refused, setRefused] = useState<string>();
  const read = useTableFile(table.model, param.name, value);
  const filed = value.startsWith("file:");
  const grid = ParamGrid.shown(kind, filed ? (read !== undefined && "grid" in read ? read.grid : "") : value, table);
  const faults = filed ? [] : grid.faults(table.rules, table.context);
  const label = ParamList.label(param);
  const edit = (changed: ParamGrid) => {
    setRefused(undefined);
    props.commit(changed.written());
  };
  const inputs = table.rules.truth === undefined ? undefined : (table.context.setting(table.rules.truth) ?? 0);
  // The grid as it now is: what the core answers goes on top of the edits made while it read.
  const latest = useRef(grid);
  useEffect(() => {
    latest.current = grid;
  });
  // What is typed in a cell and what is pasted there are read by the core, as a file is.
  const paste = async (row: number, column: number, text: string) => {
    const place = { column: kind === "numbers" || kind === "words" ? 0 : column, inputs };
    const taken = await studio.tables.numbers({ model: table.model, param: param.name }, place, text);
    if ("fault" in taken) {
      setRefused(`row ${String(row + 1)}, column ${String(column + 1)}: ${taken.fault}`);
    } else if (taken.rows.length > 0) {
      const now = latest.current;
      latest.current =
        inputs === undefined ? now.pasted(row, column, taken.rows) : now.pastedTruth(row, inputs, taken.rows);
      edit(latest.current);
    }
  };
  const take = async (file: File) => {
    const taken = await studio.tables.take({ model: table.model, param: param.name }, file.name, await file.text());
    setRefused("fault" in taken ? taken.fault : undefined);
    if ("value" in taken) {
      props.commit(taken.value);
    }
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
        paste={(row, column, text) => {
          void paste(row, column, text);
        }}
        edit={edit}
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
                  void take(file);
                }
              }}
            />
          </label>
        )}
      </div>
      {refused === undefined ? null : <em>{refused}</em>}
      {table.rules.picture === undefined ? null : (
        <GridPicture picture={table.rules.picture} rows={grid.rows} between={table.between} />
      )}
    </div>
  );
}
