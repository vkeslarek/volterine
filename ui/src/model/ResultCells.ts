/** How the cells of a table of an analysis are read. */

import type { Root } from "../plot/RootPlane";
import { Quantity } from "./Quantity";
import type { ResultTable, TableValue } from "./ResultAnswers";

/** The cells of tables. */
export class ResultCells {
  /** A cell as it is read: a percentage to a tenth, any other number with its prefix. */
  public static written(value: TableValue, unit: string): string {
    if (typeof value === "string") {
      return value;
    }
    return unit === "%" ? value.toFixed(1) : Quantity.written(value, "");
  }

  /**
   * The table as it is read: its heads and its rows of words. A column named `Unit` is no column of its own: each unit
   * stands after the number of the second column, as one word with its prefix.
   */
  public static read(table: ResultTable): { readonly heads: string[]; readonly rows: string[][] } {
    const units = table.columns.findIndex((column) => column.title === "Unit");
    const heads = table.columns.map((column) =>
      column.unit === "" ? column.title : `${column.title} (${column.unit})`,
    );
    const rows = table.rows.map((row) =>
      row.map((value, place) => {
        const own = table.columns[place]?.unit ?? "";
        const after = place === 1 ? row[units] : undefined;
        return typeof after === "string" && typeof value === "number"
          ? Quantity.written(value, after)
          : ResultCells.written(value, own);
      }),
    );
    const kept = (_: string, place: number) => place !== units;
    return { heads: heads.filter(kept), rows: rows.map((row) => row.filter(kept)) };
  }

  /** The roots of a table of kind, real and imaginary part. */
  public static roots(table: ResultTable): Root[] {
    return table.rows.flatMap(([kind, re, im]) =>
      (kind === "pole" || kind === "zero") && typeof re === "number" && typeof im === "number"
        ? [{ kind, re, im }]
        : [],
    );
  }

  /** What a root is, in words. */
  public static root(root: Root): string {
    const sign = root.im < 0 ? "−" : "+";
    const [real, imaginary] = [Quantity.written(root.re, "rad/s"), Quantity.written(Math.abs(root.im), "rad/s")];
    return `${root.kind} at ${real} ${sign} j${imaginary}`;
  }
}
