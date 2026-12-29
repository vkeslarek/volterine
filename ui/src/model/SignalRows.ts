/**
 * The signals of a result as the list at its left and the table of an operating point show them: the probes of the
 * drawing with what each reads now, the currents no probe reads any more, and the nets, all named from the drawing.
 */

import { Names } from "./Names";
import { Curves, type CurveName } from "./Curve";
import type { Design } from "./Design";
import type { PlotState } from "./Plot";
import type { Signal } from "./ResultAnswers";
import { Subjects } from "./Subjects";

/** One signal of a result under the name it has now, with the choice a press on it makes. */
export interface Listed {
  readonly group: "Probes" | "Nets" | "Results";
  readonly choice: CurveName;
  readonly name: string;
  readonly signal: Signal;
}

/** One signal in the list. */
export interface SignalRow extends Listed {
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
  /** The signals of a result over the drawing `design`. */
  public static listed(signals: readonly Signal[], design: Design, subjects: Subjects): Listed[] {
    const read = design.probes.flatMap((probe): Listed[] => {
      const choice = Subjects.probe(probe);
      const signal = subjects.signal(choice, signals);
      return signal === undefined ? [] : [{ group: "Probes", choice, name: probe.name, signal }];
    });
    const shown = new Set(read.map((each) => each.signal));
    const left = signals
      .filter((signal) => (signal.kind === "current" && !shown.has(signal)) || signal.kind === "net")
      .map((signal): Listed => {
        const choice = Curves.of({ ...signal, probe: undefined });
        const group = signal.kind === "net" ? "Nets" : "Probes";
        return { group, choice, name: subjects.recorded(signal), signal };
      });
    // What is nothing of the drawing is listed as the result orders it, after what is.
    const measures = signals
      .filter((signal) => signal.kind === "quantity")
      .map((signal): Listed => ({ group: "Results", choice: Curves.of(signal), name: signal.name, signal }));
    const drawn = [...read, ...left].sort(
      (one, other) =>
        Number(one.group === "Nets") - Number(other.group === "Nets") || Names.compare(one.name, other.name),
    );
    return [...drawn, ...measures];
  }

  /** The groups of `listed` whose names hold `search`, each row saying whether `plot` shows it. */
  public static groups(listed: readonly Listed[], plot: PlotState, search: string): SignalGroup[] {
    const wanted = search.trim().toLowerCase();
    const rows = listed
      .filter((each) => each.name.toLowerCase().includes(wanted))
      .map((each) => ({ ...each, colour: plot.curves.find((curve) => Curves.same(curve, each.choice))?.colour }));
    const groups = ["Probes", "Nets", "Results"].map((title) => ({
      title,
      rows: rows.filter((row) => row.group === title),
    }));
    return groups.filter((group) => group.rows.length > 0);
  }
}
