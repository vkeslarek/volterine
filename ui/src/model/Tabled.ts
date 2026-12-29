/** The grid of one param of one component: its rules, and what the other params say. */

import type { GridRules, ParamSpec, Part } from "./Catalog";
import type { Params } from "./Design";
import { ParamGrid, type GridContext } from "./ParamGrid";
import { Sizing } from "./Sizing";

/** What the grid field of a param needs beside its value. */
export interface Tabled {
  readonly model: string;
  readonly rules: GridRules;
  readonly context: GridContext;
  /** How the table is read between its points, which the curve beside it is drawn by. */
  readonly between: string;
}

/** The tables of a component. */
export class Tables {
  /** The points of a waveform: times and values. */
  private static readonly WAVEFORM: GridRules = {
    columns: ["Time (s)", "Value"],
    picture: "curve",
    rising: true,
    fromZero: false,
    least: 2,
    blank: false,
    states: false,
  };

  /** The grid of `param` of a component of `part` with `params`, when it is edited as one. */
  public static of(part: Part, model: string, params: Params, param: ParamSpec): Tabled | undefined {
    const rules = part.grids?.[param.name];
    if (rules === undefined) {
      return undefined;
    }
    const sizing = new Sizing(part, params);
    const rows = (name: string) => {
      const kind = part.grids?.[name]?.columnsAs === undefined ? "numbers" : "matrix";
      const text = sizing.text(name);
      const table = name === param.name || rules.columnsAs === name || rules.rowsAs === name;
      return text === undefined || text.startsWith("file:") || !table ? undefined : ParamGrid.cells(kind, text).length;
    };
    const between = sizing.text("between") ?? "Linear";
    return { model, rules, between, context: { setting: (name) => sizing.setting(name), rows } };
  }

  /** The grid of the points of a waveform `model`. */
  public static waveform(model: string, param: ParamSpec): Tabled | undefined {
    const context = { setting: () => undefined, rows: () => undefined };
    const points = { model, rules: Tables.WAVEFORM, context, between: "Linear" };
    return param.kind === "points" ? points : undefined;
  }
}
