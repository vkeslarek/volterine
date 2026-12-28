/** The entries of the legend of a plot: each curve with its name now, the signal it shows and why it shows none. */

import { type Curve } from "./Curve";
import type { Signal } from "./ResultAnswers";
import type { Subjects } from "./Subjects";

/** One entry. */
export interface LegendEntry {
  readonly curve: Curve;
  readonly name: string;
  readonly signal: Signal | undefined;
  /** Why there is no curve; absent when there is one. */
  readonly missing: "removed from the drawing" | "not in this result" | undefined;
}

/** Building the legend. */
export class Legend {
  /** The entries of `curves` over `signals`, as the drawing of `subjects` has them. */
  public static entries(curves: readonly Curve[], signals: readonly Signal[], subjects: Subjects): LegendEntry[] {
    return curves.map((curve) => {
      const signal = subjects.signal(curve, signals);
      const lack = subjects.has(curve) ? "not in this result" : "removed from the drawing";
      return { curve, name: subjects.name(curve), signal, missing: signal === undefined ? lack : undefined };
    });
  }
}
