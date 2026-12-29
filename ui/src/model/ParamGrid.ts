/**
 * A table as the grid edits it: the text of its param cut into rows and cells, the edits and the paste from a
 * spreadsheet, and what is wrong at which cell. The core refuses the same tables.
 */

import type { GridRules, ParamSpec } from "./Catalog";
import { Quantity } from "./Quantity";

/** How the text of a table is written. */
export type TableKind = "points" | "numbers" | "matrix" | "words" | "bits";

/** What the other params of the component say. */
export interface GridContext {
  /** The whole number a setting says. */
  setting(name: string): number | undefined;
  /** The rows of another table. */
  rows(name: string): number | undefined;
}

/** One fault: of a cell, of a row without `column`, of the table without `row`. */
export interface GridFault {
  readonly row?: number | undefined;
  readonly column?: number | undefined;
  readonly said: string;
}

/** The rows of one table. */
export class ParamGrid {
  public readonly kind: TableKind;
  public readonly rows: readonly (readonly string[])[];

  /** A grid with these rows. */
  public constructor(kind: TableKind, rows: readonly (readonly string[])[]) {
    this.kind = kind;
    this.rows = rows;
  }

  /** The kind of grid a param is edited in, if it is one. */
  public static kindOf(param: ParamSpec): TableKind | undefined {
    const kinds = ["points", "numbers", "matrix", "words", "bits"] as const;
    return kinds.find((kind) => kind === param.kind);
  }

  /** The words of `text`, set apart by blanks or commas. */
  private static words(text: string): string[] {
    return text.split(/[\s,]+/).filter((word) => word !== "");
  }

  /** The rows of the text of a table, each of its cells. */
  public static cells(kind: TableKind, text: string): string[][] {
    switch (kind) {
      case "points":
        return text
          .split(",")
          .map((row) => ParamGrid.words(row))
          .filter((row) => row.length > 0);
      case "matrix":
        return text
          .split(";")
          .map((row) => ParamGrid.words(row))
          .filter((row) => row.length > 0);
      case "bits":
        return Array.from(text.trim(), (level) => [level]);
      case "numbers":
      case "words":
        return ParamGrid.words(text).map((word) => [word]);
    }
  }

  /** The grid of `text`. */
  public static read(kind: TableKind, text: string): ParamGrid {
    return new ParamGrid(kind, ParamGrid.cells(kind, text));
  }

  /** A truth table of `inputs` inputs, a row for every combination, `?` where it has no output. */
  public static truth(text: string, inputs: number): ParamGrid {
    const levels = Array.from(text.trim());
    const count = Math.max(2 ** inputs, levels.length);
    return new ParamGrid(
      "bits",
      Array.from({ length: count }, (_, row) => [levels[row] ?? "?"]),
    );
  }

  /** The grid a field shows: a truth table with all its rows, a table left out as zeros. */
  public static shown(kind: TableKind, text: string, table: { rules: GridRules; context: GridContext }): ParamGrid {
    const { rules, context } = table;
    if (rules.truth !== undefined) {
      return ParamGrid.truth(text, context.setting(rules.truth) ?? 0);
    }
    if (rules.blank && text.trim() === "" && rules.rowsAs !== undefined) {
      return new ParamGrid(
        kind,
        Array.from({ length: context.rows(rules.rowsAs) ?? 0 }, () => ["0"]),
      );
    }
    return ParamGrid.read(kind, text);
  }

  /** The titles of the columns: the rules', or their numbers. */
  public titles(rules: GridRules): string[] {
    const count = Math.max(...this.rows.map((row) => row.length), rules.columns.length);
    return Array.from({ length: count }, (_, column) => rules.columns[column] ?? String(column + 1));
  }

  /** What a row is called: its state, its address or its number. */
  public rowTitle(row: number, rules: GridRules): string {
    return String(rules.states || this.kind === "words" ? row : row + 1);
  }

  /** The names of the inputs of a truth table. */
  public inputTitles(inputs: number): string {
    return Array.from({ length: inputs }, (_, place) => `a${String(place + 1)}`).join(" ");
  }

  /** The inputs of the row `row` of a truth table. */
  public inputsOf(row: number, inputs: number): string {
    return row.toString(2).padStart(inputs, "0").split("").join(" ");
  }

  /** The text the param holds. */
  public written(): string {
    const joined = (between: string) => this.rows.map((row) => row.join(" ")).join(between);
    switch (this.kind) {
      case "points":
        return joined(", ");
      case "matrix":
        return joined("; ");
      case "bits":
        return joined("");
      case "numbers":
      case "words":
        return joined(" ");
    }
  }

  /** The grid with `text` in a cell; a cell is one word, so a blank one is left as it was. */
  public with(row: number, column: number, text: string): ParamGrid {
    const word = text.trim().replaceAll(/[\s,;]+/g, "");
    if (word === "") {
      return this;
    }
    const rows = this.rows.map((cells, place) =>
      place === row ? cells.map((cell, each) => (each === column ? word : cell)) : cells,
    );
    return new ParamGrid(this.kind, rows);
  }

  /** The grid with one row more, after the last: its first cell one above it where the first cells grow. */
  public added(rules: GridRules): ParamGrid {
    const last = this.rows.at(-1) ?? rules.columns.map(() => "0");
    const first = Quantity.read(last[0] ?? "0") ?? 0;
    const row = last.map((cell, column) => (column === 0 && rules.rising ? String(first + 1) : cell));
    const rows = this.rows.length === 0 ? [row.length === 0 ? ["0"] : row] : [...this.rows, row];
    // A square table grows both ways.
    return new ParamGrid(
      this.kind,
      rules.columnsAs !== undefined && rules.columnsAs === rules.rowsAs ? ParamGrid.squared(rows) : rows,
    );
  }

  /** The grid without the row `row`. */
  public dropped(row: number, rules: GridRules): ParamGrid {
    const rows = this.rows.filter((_, place) => place !== row);
    const square = rules.columnsAs !== undefined && rules.columnsAs === rules.rowsAs;
    return new ParamGrid(this.kind, square ? rows.map((cells) => cells.filter((_, each) => each !== row)) : rows);
  }

  /** `rows`, each as long as there are rows, the new cells 0. */
  private static squared(rows: readonly (readonly string[])[]): string[][] {
    return rows.map((cells) => Array.from({ length: rows.length }, (_, column) => cells[column] ?? "0"));
  }

  /** The lines and cells of text copied from a spreadsheet, without the lines of titles above the numbers. */
  private static pastedCells(text: string): string[][] {
    const lines = text.split(/\r?\n/).filter((line) => line.trim() !== "");
    const cells = lines.map((line) => {
      const marked = /[\t;,]/.test(line);
      return line
        .trim()
        .split(marked ? /[\t;,]/ : /\s+/)
        .map((cell) => cell.trim())
        .filter((cell) => cell !== "");
    });
    const first = cells.findIndex((row) => row.some((cell) => Quantity.read(cell) !== undefined || /^0x/i.test(cell)));
    return first < 0 ? [] : cells.slice(first);
  }

  /** Whether `text` is more than one cell. */
  public static isBlock(text: string): boolean {
    return /[\t\n;,]|\S\s+\S/.test(text.trim());
  }

  /** The grid with the copied `text` from the cell at `row` and `column` on, longer and wider where it has to be. */
  public pasted(row: number, column: number, text: string): ParamGrid {
    const block = ParamGrid.pastedCells(text);
    // One line pasted into a list fills the list, one number to a row.
    const list = this.kind === "numbers" || this.kind === "words";
    const lines = list ? block.flat().map((cell) => [cell]) : block;
    const rows = this.rows.map((cells) => [...cells]);
    const width = Math.max(rows[0]?.length ?? 0, column + Math.max(0, ...lines.map((line) => line.length)));
    lines.forEach((line, down) => {
      const cells = rows[row + down] ?? Array.from({ length: width }, () => "0");
      line.forEach((cell, across) => {
        cells[column + across] = cell;
      });
      rows[row + down] = cells;
    });
    return new ParamGrid(this.kind, rows);
  }

  /**
   * A truth table with the copied `text`. Lines of every input and then the output go to the rows their inputs say: two
   * outputs for one row are marked `!`, a row not given `?`. A single column fills the outputs from `row` on.
   */
  public pastedTruth(row: number, inputs: number, text: string): ParamGrid {
    const lines = ParamGrid.pastedCells(text);
    if (lines.every((line) => line.length === inputs + 1)) {
      const found = new Map<number, string>();
      for (const line of lines) {
        const place = Number.parseInt(line.slice(0, inputs).join(""), 2);
        const output = line[inputs] ?? "?";
        const before = found.get(place);
        found.set(place, before === undefined || before === output ? output : "!");
      }
      return new ParamGrid(
        "bits",
        Array.from({ length: 2 ** inputs }, (_, place) => [found.get(place) ?? "?"]),
      );
    }
    const levels = lines.flat();
    return new ParamGrid(
      "bits",
      this.rows.map((cells, place) => [levels[place - row] ?? cells[0] ?? "?"]),
    );
  }

  /** The number a whole cell says: decimal, `0x` or `0b`. */
  private static whole(cell: string): number | undefined {
    return /^(\d+|0x[\da-f]+|0b[01]+)$/i.test(cell) ? Number(cell) : undefined;
  }

  /** What is wrong, each at its cell. */
  public faults(rules: GridRules, context: GridContext): GridFault[] {
    const cells = this.cellFaults(rules);
    return [
      ...this.shapeFaults(rules, context),
      ...cells,
      ...(cells.length === 0 ? this.orderFaults(rules) : []),
      ...this.stateFaults(rules),
      ...this.wordFaults(rules, context),
    ];
  }

  /** Cells that are no value. */
  private cellFaults(rules: GridRules): GridFault[] {
    return this.rows.flatMap((cells, row) =>
      cells.flatMap((cell, column) => {
        if (this.kind === "bits") {
          const said = cell === "?" ? "no output" : cell === "!" ? "two different outputs" : "0 or 1";
          return cell === "0" || cell === "1" ? [] : [{ row, column, said }];
        }
        const whole = this.kind === "words" || rules.states;
        const read = whole ? ParamGrid.whole(cell) : Quantity.read(cell);
        return read === undefined ? [{ row, column, said: whole ? "a whole number" : "a number" }] : [];
      }),
    );
  }

  /** Too few rows, or not as many rows or columns as another table says. */
  private shapeFaults(rules: GridRules, context: GridContext): GridFault[] {
    const found: GridFault[] = [];
    if (this.rows.length < rules.least) {
      found.push({ said: `needs at least ${String(rules.least)} rows` });
    }
    const wanted = rules.rowsAs === undefined ? undefined : context.rows(rules.rowsAs);
    if (wanted !== undefined && wanted !== this.rows.length) {
      found.push({ said: `${String(this.rows.length)} rows, and it needs ${String(wanted)}` });
    }
    const across = rules.columnsAs === undefined ? undefined : context.rows(rules.columnsAs);
    this.rows.forEach((cells, row) => {
      if (across !== undefined && cells.length !== across) {
        found.push({ row, said: `${String(cells.length)} numbers, and it needs ${String(across)}` });
      }
    });
    return found;
  }

  /** The rows whose first cell is not above the one before. */
  private orderFaults(rules: GridRules): GridFault[] {
    if (!rules.rising) {
      return [];
    }
    const firsts = this.rows.map((cells) => Quantity.read(cells[0] ?? "") ?? 0);
    return firsts.flatMap((value, row) => {
      if (row === 0) {
        return rules.fromZero && value < 0 ? [{ row, column: 0, said: "may not be below 0" }] : [];
      }
      const before = firsts[row - 1] ?? 0;
      if (value > before) {
        return [];
      }
      const said =
        value === before ? "the same as the row above: give it a larger one" : "below the row above: sort the rows";
      return [{ row, column: 0, said }];
    });
  }

  /** A next state that is none and an output that is no level. */
  private stateFaults(rules: GridRules): GridFault[] {
    if (!rules.states) {
      return [];
    }
    return this.rows.flatMap((cells, row) => {
      const [low, high, output] = cells.map((cell) => ParamGrid.whole(cell));
      const found: GridFault[] = [low, high].flatMap((next, column) =>
        next !== undefined && next >= this.rows.length ? [{ row, column, said: "there is no such state" }] : [],
      );
      if (output !== undefined && output > 1) {
        found.push({ row, column: 2, said: "the output is 0 or 1" });
      }
      return found;
    });
  }

  /** What is worth knowing of a table that is not wrong: the states that nothing reaches from state 0. */
  public remarks(rules: GridRules): string[] {
    if (!rules.states) {
      return [];
    }
    const reached = new Set([0]);
    // A set is walked through what is added to it while it is walked.
    for (const state of reached) {
      for (const cell of this.rows[state]?.slice(0, 2) ?? []) {
        const next = ParamGrid.whole(cell);
        if (next !== undefined && next < this.rows.length) {
          reached.add(next);
        }
      }
    }
    return this.rows.flatMap((_, state) =>
      reached.has(state) ? [] : [`Nothing reaches state ${String(state)} from state 0.`],
    );
  }

  /** More words than the address reaches, and words that do not fit. */
  private wordFaults(rules: GridRules, context: GridContext): GridFault[] {
    const address = rules.addressBits === undefined ? undefined : context.setting(rules.addressBits);
    const bits = rules.wordBits === undefined ? undefined : context.setting(rules.wordBits);
    if (address === undefined || bits === undefined) {
      return [];
    }
    const found: GridFault[] = [];
    if (this.rows.length > 2 ** address) {
      found.push({ said: `${String(this.rows.length)} words, and the address reaches ${String(2 ** address)}` });
    }
    this.rows.forEach((cells, row) => {
      const word = ParamGrid.whole(cells[0] ?? "");
      if (word !== undefined && word > 2 ** bits - 1) {
        found.push({ row, column: 0, said: `${String(bits)} data bits go up to ${String(2 ** bits - 1)}` });
      }
    });
    return found;
  }
}
