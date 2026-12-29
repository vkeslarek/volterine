/**
 * What is typed, pasted or chosen for a table: the core reads it, and what it cannot take or can take in several ways is
 * held beside the table until the person says.
 */

import type { Edits } from "./Edits";
import type { Store } from "./Store";
import type { Filed, Place, Reading, TableFiles } from "./TableFiles";

/** A table of one component. */
export interface Owned extends Filed {
  readonly component: string;
}

/** Something not taken: a text of a cell, or a file. */
export interface Held {
  /** The cell it was meant for. */
  readonly cell?: { readonly row: number; readonly column: number } | undefined;
  /** The text typed there, which the cell goes on showing. */
  readonly typed?: string | undefined;
  /** The file chosen. */
  readonly file?: { readonly name: string; readonly text: string } | undefined;
  /** Why it was refused. */
  readonly said?: string | undefined;
  /** The ways it may be read, when there are several. */
  readonly readings: readonly Reading[];
}

/** Where the rows of a text go once they are known. */
export type Land = (rows: readonly (readonly string[])[]) => void;

/** The entries into the tables of the drawing in view. */
export class TableEntry {
  private readonly store: Store;
  private readonly files: TableFiles;
  private readonly edits: Edits;

  /** The entries read by `files` and counted in `edits`. */
  public constructor(store: Store, files: TableFiles, edits: Edits) {
    this.store = store;
    this.files = files;
    this.edits = edits;
  }

  /** What the key of the table `owned` in the drawing in view begins with. */
  public prefix(owned: Owned): string {
    return `${this.store.get().active}\n${owned.component}\n${owned.param}\n`;
  }

  /** Has `text` read for `place`, and lands its rows from the cell at `row` and `column`, or holds it. */
  public enter(owned: Owned, row: number, place: Place, text: string, land: Land): Promise<void> {
    const cell = { row, column: place.column };
    const key = `${this.prefix(owned)}${String(row)} ${String(place.column)}`;
    const typed = place.typed === true ? text : undefined;
    const work = async () => {
      const answer = await this.files.numbers(owned, place, text);
      if ("rows" in answer) {
        this.drop(key);
        land(answer.rows);
      } else if ("fault" in answer) {
        this.hold(key, { cell, typed, said: answer.fault, readings: [] });
      } else {
        this.hold(key, { cell, typed, readings: answer.readings });
      }
    };
    return this.edits.add(work());
  }

  /** Has the file called `name` copied into the project, read as `reading` where one was chosen. */
  public take(
    owned: Owned,
    name: string,
    text: string,
    commit: (value: string) => void,
    reading?: string,
  ): Promise<void> {
    const key = `${this.prefix(owned)}file`;
    const file = { name, text };
    const work = async () => {
      const answer = await this.files.take(owned, name, text, reading);
      if ("value" in answer) {
        this.drop(key);
        commit(answer.value);
      } else if ("fault" in answer) {
        this.hold(key, { file, said: answer.fault, readings: [] });
      } else {
        this.hold(key, { file, readings: answer.readings });
      }
    };
    return this.edits.add(work());
  }

  /** Forgets what is held under `key`. */
  public drop(key: string): void {
    const { held } = this.store.get();
    if (key in held) {
      this.store.set({ held: Object.fromEntries(Object.entries(held).filter(([other]) => other !== key)) });
    }
  }

  /** Forgets all that is held of the table `owned`, whose rows are no longer where they were. */
  public clear(owned: Owned): void {
    const prefix = this.prefix(owned);
    const kept = Object.entries(this.store.get().held).filter(([key]) => !key.startsWith(prefix));
    this.store.set({ held: Object.fromEntries(kept) });
  }

  private hold(key: string, held: Held): void {
    this.store.set({ held: { ...this.store.get().held, [key]: held } });
  }
}
