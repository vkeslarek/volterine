/** The files of tables: taken into the project of the drawing in view, and read from it. */

import type { Backend } from "./Backend";
import type { Json } from "./Json";
import { Projects } from "./Projects";
import type { Store } from "./Store";

/** What a file of a table holds, or why it cannot be had. */
export type FileRead =
  { readonly grid: string; readonly changed: boolean; readonly read: string } | { readonly fault: string };

/** The table a param of a model names a file for. */
export interface Filed {
  readonly model: string;
  readonly param: string;
}

/** Where in a table a text goes: the column of its first cell, the inputs of a truth table, and whether it was typed. */
export interface Place {
  readonly column: number;
  readonly inputs?: number | undefined;
  readonly typed?: boolean | undefined;
}

/** The rows of a text, and how they were read: `2 columns, comma between`. */
export interface Rows {
  readonly rows: string[][];
  readonly read: string;
}

/** One way a text may be read: its name, what it makes of the text, and the rows of a paste read so. */
export interface Reading extends Rows {
  readonly id: string;
  readonly said: string;
}

/** The core's files of tables. */
export class TableFiles {
  /** For the folder of the project. */
  private readonly store: Store;
  /** The core. */
  private readonly backend: Backend;

  /** The files over `backend`. */
  public constructor(store: Store, backend: Backend) {
    this.store = store;
    this.backend = backend;
  }

  /** Copies a file called `name` into the project: what the param holds, how it may be read, or why it was refused. */
  public async take(
    table: Filed,
    name: string,
    text: string,
    reading?: string,
  ): Promise<{ value: string } | { readings: Reading[] } | { fault: string }> {
    const directory = this.store.tab()?.directory ?? "";
    const { model, param } = table;
    try {
      const answer = await this.backend.call("take_table_file", { directory, model, param, name, text, reading });
      const readings = answer.field("readings").optional((list) => TableFiles.readings(list));
      return readings === undefined ? { value: answer.field("value").text() } : { readings };
    } catch (error) {
      return { fault: Projects.said(error) };
    }
  }

  /** The cells of `text` pasted or typed at `place`, as the core reads them: one way, several or none. */
  public async numbers(
    table: Filed,
    place: Place,
    text: string,
  ): Promise<Rows | { readings: Reading[] } | { fault: string }> {
    const { model, param } = table;
    try {
      const answer = await this.backend.call("read_numbers", { model, param, ...place, text });
      const readings = answer.field("readings").optional((list) => TableFiles.readings(list));
      return readings === undefined ? TableFiles.rows(answer) : { readings };
    } catch (error) {
      return { fault: Projects.said(error) };
    }
  }

  private static rows(json: Json): Rows {
    const rows = json.field("rows").list((row) => row.list((cell) => cell.text()));
    return { rows, read: json.field("read").text() };
  }

  private static readings(json: Json): Reading[] {
    return json.list((each) => ({
      id: each.field("id").text(),
      said: each.field("said").text(),
      ...TableFiles.rows(each),
    }));
  }

  /** The table of the param value `value`. */
  public async read(table: Filed, value: string): Promise<FileRead> {
    const directory = this.store.tab()?.directory ?? "";
    try {
      const answer = await this.backend.call("table_file", { directory, ...table, value });
      const changed = answer.field("changed").boolean();
      return { grid: answer.field("grid").text(), changed, read: answer.field("read").text() };
    } catch (error) {
      return { fault: Projects.said(error) };
    }
  }
}
