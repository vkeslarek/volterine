/**
 * The measurements of a plot: one picked from the list of functions on curves of the plot, which follows their names,
 * or one a person typed. Each is over the whole curve or between the cursors.
 */

import type { CurveName } from "./Curve";
import type { PlotState } from "./Plot";
import type { Subjects } from "./Subjects";

/** What is measured: a function on curves, with the numbers it asks, or a text. */
export type Asked =
  | {
      readonly kind: "picked";
      readonly name: string;
      readonly curves: readonly CurveName[];
      readonly numbers: readonly string[];
    }
  | { readonly kind: "typed"; readonly text: string };

/** One measurement of a plot. */
export interface Measure {
  readonly id: number;
  readonly asked: Asked;
  /** Whether it is over what lies between the cursors. */
  readonly between: boolean;
}

/** Keeping the measurements of a plot. */
export class Measures {
  /** `plot` with a measurement of `asked` more. */
  public static added(plot: PlotState, asked: Asked): PlotState {
    const id = Math.max(0, ...plot.measures.map((each) => each.id)) + 1;
    return { ...plot, measures: [...plot.measures, { id, asked, between: false }] };
  }

  /** `plot` without the measurement `id`. */
  public static removed(plot: PlotState, id: number): PlotState {
    return { ...plot, measures: plot.measures.filter((each) => each.id !== id) };
  }

  /** `plot` with the measurement `id` over the whole curve when it was between the cursors, and the other way round. */
  public static switched(plot: PlotState, id: number): PlotState {
    const measures = plot.measures.map((each) => (each.id === id ? { ...each, between: !each.between } : each));
    return { ...plot, measures };
  }

  /** The text that asks for `measure`, with the names the drawing has now. */
  public static text({ asked }: Measure, subjects: Subjects): string {
    if (asked.kind === "typed") {
      return asked.text;
    }
    const named = asked.curves.map((curve) => subjects.written(curve));
    return `${asked.name}(${[...named, ...asked.numbers].join(", ")})`;
  }

  /** The range a measurement is over: what lies between the cursors when it asks for that and both stand. */
  public static range({ between }: Measure, plot: PlotState): readonly [number, number] | undefined {
    const { a, b } = plot;
    return between && a !== undefined && b !== undefined ? [Math.min(a.at, b.at), Math.max(a.at, b.at)] : undefined;
  }
}
