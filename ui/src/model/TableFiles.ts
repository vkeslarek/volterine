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
