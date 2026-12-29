/** Curves that carry one varied value: one colour scale over them, from the least value to the greatest. */

import type { Signal } from "./ResultAnswers";

/** The ends of the varied value among the curves of a plot. */
export type Ends = readonly [number, number];

/** Reading a family. */
export class Family {
  /** The ends of the values that `signals` carry; none where none of them carries one. */
  public static ends(signals: readonly (Signal | undefined)[]): Ends | undefined {
    const values = signals.flatMap((signal) => (signal?.varied === undefined ? [] : [signal.varied]));
    return values.length === 0 ? undefined : [Math.min(...values), Math.max(...values)];
  }

  /** The colour of the value `value` of a family with `ends`, between the colours `low` and `high`. */
  public static colour(value: number, [least, greatest]: Ends, low: string, high: string): string {
    const share = greatest > least ? Math.round(((value - least) / (greatest - least)) * 100) : 0;
    return `color-mix(in oklab, ${high} ${String(share)}%, ${low})`;
  }
}
