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
