/** What the signals of an S-parameter result are of, and which of them a plot starts with. */

import { Curves, type Curve } from "./Curve";
import type { ResultAnalysis, Signal } from "./ResultAnswers";

/** `S21`, or `S10_1` beyond nine ports. */
const ENTRY = /^S(?:(\d)(\d)|(\d+)_(\d+))$/;

/** S parameters. */
export class Scattering {
  /** The port, from 0, that the signal `name` is the reflection of; none for a transmission or another signal. */
  public static reflected(name: string): number | undefined {
    const found = ENTRY.exec(name);
    if (found === null) {
      return undefined;
    }
    const [, to = found[3], from = found[4]] = found;
    return to === from ? Number(to) - 1 : undefined;
  }

  /**
   * The curves a plot of `analysis` starts with. Of S parameters those of the transmissions, for the chart beside it
   * has the reflections; with one port there is only its reflection.
   */
  public static first(analysis: ResultAnalysis, signals: readonly Signal[]): Curve[] {
    const passing =
      analysis === "sp" ? signals.filter((signal) => Scattering.reflected(signal.name) === undefined) : [];
    return Curves.first(passing.length > 0 ? passing : signals);
  }
}
