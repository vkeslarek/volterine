/**
 * What is typed, pasted or chosen for a table: the core reads it, and what it cannot take or can take in several ways is
 * held beside the table until the person says. It is held for that part and the rows as they are: an undo, a row dropped
 * or added and a paste over it forget it.
 */

import type { Edits } from "./Edits";
import type { Store } from "./Store";
import type { Tab, Drawn } from "./State";
import type { Filed, Place, Reading, Rows, TableFiles } from "./TableFiles";

/** A table of one component. */
export interface Owned extends Filed {
  /** The identity of the component, which its name is not. */
  readonly component: string;
  /** What the table is called. */
  readonly label: string;
}

/** A cell of a table. */
export interface Cell {
  readonly row: number;
  readonly column: number;
  /** What it is called: `row 2, Value`. */
  readonly called: string;
}

/** Something not taken: a text of a cell, or a file. */
export interface Held {
  /** The identity of the component, and the model whose param the table is. */
  readonly component: string;
  readonly model: string;
  /** The table and the cell or the file, as said to a person. */
  readonly where: string;
  /** The cell it was meant for. */
  readonly cell?: Cell | undefined;
  /** The text typed there, which the cell goes on showing. */
  readonly typed?: string | undefined;
  /** The file chosen. */
  readonly file?: { readonly name: string; readonly text: string } | undefined;
  /** Why it was refused. */
  readonly said?: string | undefined;
  /** The ways it may be read, when there are several. */
  readonly readings: readonly Reading[];
}

/** How a paste was read, and the table it left. */
export interface Told {
  readonly value: string;
  readonly read: string;
}

/** Puts rows in a table once they are known, and answers the text of the table then. */
export type Land = (rows: readonly (readonly string[])[]) => string;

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

  /** What the key of the table `owned` begins with. */
  public static prefix(owned: Owned): string {
    return `${owned.component}\n${owned.model}\n${owned.param}\n`;
  }

  /** What is held of the table `owned`, by its key. */
  public static of(tab: Drawn | undefined, owned: Owned): (readonly [string, Held])[] {
    return Object.entries(tab?.held ?? {}).filter(([key]) => key.startsWith(TableEntry.prefix(owned)));
  }

  /** Has `text` read for `place`, and lands its rows from `cell` on, or holds it. */
  public enter(owned: Owned, cell: Cell, place: Place, text: string, land: Land): Promise<void> {
    const directory = this.store.get().active;
    const key = `${TableEntry.prefix(owned)}${String(cell.row)} ${String(cell.column)}`;
    const typed = place.typed === true ? text : undefined;
    const { component, model } = owned;
    const meant = { component, model, where: `${owned.label}, ${cell.called}`, cell, typed };
    const work = async () => {
      const answer = await this.files.numbers(owned, place, text);
      if ("rows" in answer) {
        this.settle(owned, cell, place, answer, land, directory);
      } else if ("fault" in answer) {
        this.hold(directory, key, { ...meant, said: answer.fault, readings: [] });
      } else {
        this.hold(directory, key, { ...meant, readings: answer.readings });
      }
    };
    return this.edits.add(work());
  }

  /** Lands `read` from `cell` on, over what was held there, and says how a paste was read. */
  public settle(
    owned: Owned,
    cell: Cell,
    place: Place,
    { rows, read }: Rows,
    land: Land,
    directory = this.store.get().active,
  ): void {
    const wide = Math.max(1, ...rows.map((row) => row.length));
    // The rows of a truth table with their inputs go where these say, all over it.
    const everywhere = place.inputs !== undefined && wide > 1;
    this.keep(directory, owned, ({ cell: other }) => {
      const down = (other?.row ?? -1) - cell.row;
      const across = (other?.column ?? -1) - cell.column;
      const under = down >= 0 && down < Math.max(1, rows.length) && across >= 0 && across < wide;
      return !everywhere && !under;
    });
    const value = land(rows);
    if (place.typed !== true && rows.length > 0) {
      const told = this.tab(directory)?.told ?? {};
      this.store.update({ told: { ...told, [TableEntry.prefix(owned)]: { value, read } } }, directory);
    }
  }

  /** Has the file called `name` copied into the project, read as `reading` where one was chosen. */
  public take(
    owned: Owned,
    name: string,
    text: string,
    commit: (value: string) => void,
    reading?: string,
  ): Promise<void> {
    const directory = this.store.get().active;
    const key = `${TableEntry.prefix(owned)}file`;
    const { component, model } = owned;
    const meant = { component, model, where: `${owned.label}, ${name}`, file: { name, text } };
    const work = async () => {
      const answer = await this.files.take(owned, name, text, reading);
      if ("value" in answer) {
        this.keep(directory, owned, () => false);
        commit(answer.value);
      } else if ("fault" in answer) {
        this.hold(directory, key, { ...meant, said: answer.fault, readings: [] });
      } else {
        this.hold(directory, key, { ...meant, readings: answer.readings });
      }
    };
    return this.edits.add(work());
  }

  /** Forgets what is held of the table `owned` for the cell at `row` and `column`, or, with neither, of a file. */
  public drop(owned: Owned, row?: number, column?: number): void {
    this.keep(this.store.get().active, owned, ({ cell }) => cell?.row !== row || cell?.column !== column);
  }

  /** Forgets all that is held of the table `owned`, whose rows are no longer where they were. */
  public clear(owned: Owned): void {
    this.keep(this.store.get().active, owned, () => false);
  }

  /** Forgets what is held for rows that the table `owned`, of `rows` rows, no longer has. */
  public within(owned: Owned, rows: number): void {
    this.keep(this.store.get().active, owned, ({ cell }) => cell === undefined || cell.row < rows);
  }

  private tab(directory: string): Tab | undefined {
    return this.store.get().tabs.find((each) => each.directory === directory);
  }

  /** Keeps of what is held of the table `owned` what `wanted` says. */
  private keep(directory: string, owned: Owned, wanted: (held: Held) => boolean): void {
    const all = Object.entries(this.tab(directory)?.held ?? {});
    const prefix = TableEntry.prefix(owned);
    const kept = all.filter(([key, held]) => !key.startsWith(prefix) || wanted(held));
    if (kept.length < all.length) {
      this.store.update({ held: Object.fromEntries(kept) }, directory);
    }
  }

  private hold(directory: string, key: string, held: Held): void {
    this.store.update({ held: { ...this.tab(directory)?.held, [key]: held } }, directory);
  }
}
