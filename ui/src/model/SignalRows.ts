/** The signals of a result as the list at its left shows them: probes, nets and currents, searched by name. */

import { Curves } from "./Curve";
import type { PlotState } from "./Plot";
import type { Signal } from "./ResultAnswers";

/** One signal in the list. */
export interface SignalRow {
  readonly signal: Signal;
  /** The colour number of its curve; absent when the plot does not show it. */
  readonly colour: number | undefined;
}

/** A group of the list. */
export interface SignalGroup {
  readonly title: string;
  readonly rows: readonly SignalRow[];
}

/** Grouping signals. */
export class SignalRows {
  /** The groups of `signals` whose names hold `search`, each row saying whether `plot` shows it. */
  public static groups(signals: readonly Signal[], plot: PlotState, search: string): SignalGroup[] {
    const wanted = search.trim().toLowerCase();
    const found = signals.filter((signal) => signal.name.toLowerCase().includes(wanted));
    const rows = found.map((signal) => ({
      signal,
      colour: plot.curves.find((curve) => Curves.find(curve, signals) === signal)?.colour,
    }));
    const groups = [
      { title: "Probes", rows: rows.filter((row) => row.signal.kind !== "net") },
      { title: "Nets", rows: rows.filter((row) => row.signal.kind === "net") },
    ];
    return groups.filter((group) => group.rows.length > 0);
  }
}
