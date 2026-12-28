/** The entries of the legend of a plot: each curve with its name in the result, or that the result lacks it. */

import { Curves, type Curve } from "./Curve";
import type { Signal } from "./ResultAnswers";

/** One entry. */
export interface LegendEntry {
  readonly curve: Curve;
  readonly name: string;
  readonly present: boolean;
}

/** Building the legend. */
export class Legend {
  /** The entries of `curves` over `signals`: a probe keeps its own name, a net takes that of the result. */
  public static entries(curves: readonly Curve[], signals: readonly Signal[]): LegendEntry[] {
    return curves.map((curve) => {
      const signal = Curves.find(curve, signals);
      const own = curve.kind === "voltage" || signal === undefined;
      return { curve, name: own ? curve.name : signal.name, present: signal !== undefined };
    });
  }
}
