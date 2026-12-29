/** The files of tables: taken into the project of the drawing in view, and read from it. */

import type { Backend } from "./Backend";
import { Projects } from "./Projects";
import type { Store } from "./Store";

/** What a file of a table holds, or why it cannot be had. */
export type FileRead = { readonly grid: string; readonly changed: boolean } | { readonly fault: string };

/** The table a param of a model names a file for. */
export interface Filed {
  readonly model: string;
  readonly param: string;
}

/** Where in a table a text goes: the column of its first cell, and the inputs of a truth table. */
export interface Place {
  readonly column: number;
  readonly inputs?: number | undefined;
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

  /** Copies a file called `name` with `text` into the project: what the param then holds, or why it was refused. */
  public async take(table: Filed, name: string, text: string): Promise<{ value: string } | { fault: string }> {
    const directory = this.store.tab()?.directory ?? "";
    try {
      const answer = await this.backend.call("take_table_file", { directory, ...table, name, text });
      return { value: answer.field("value").text() };
    } catch (error) {
      return { fault: Projects.said(error) };
    }
  }

  /** The cells of `text` pasted or typed at `place` of a table, as the core reads them, or why it does not. */
  public async numbers(table: Filed, place: Place, text: string): Promise<{ rows: string[][] } | { fault: string }> {
    try {
      const answer = await this.backend.call("read_numbers", { ...table, ...place, text });
      return { rows: answer.field("rows").list((row) => row.list((cell) => cell.text())) };
    } catch (error) {
      return { fault: Projects.said(error) };
    }
  }

  /** The table of the param value `value`. */
  public async read(table: Filed, value: string): Promise<FileRead> {
    const directory = this.store.tab()?.directory ?? "";
    try {
      const answer = await this.backend.call("table_file", { directory, ...table, value });
      return { grid: answer.field("grid").text(), changed: answer.field("changed").boolean() };
    } catch (error) {
      return { fault: Projects.said(error) };
    }
  }
}
