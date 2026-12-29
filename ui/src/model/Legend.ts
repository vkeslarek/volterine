/** The entries of the legend of a plot: each curve with its name now, the signal it shows and why it shows none. */

import { Curves, type Curve } from "./Curve";
import { Family, type Ends } from "./Family";
import { Quantity } from "./Quantity";
import type { Signal } from "./ResultAnswers";
import type { Subjects } from "./Subjects";

/** One entry. */
export interface LegendEntry {
  readonly curve: Curve;
  readonly name: string;
  readonly signal: Signal | undefined;
  /** Why there is no curve; absent when there is one. */
  readonly missing: string | undefined;
  /** Of the one entry of a family: all its curves, and the ends of the value they vary. */
  readonly family?: { readonly curves: readonly Curve[]; readonly ends: Ends };
}

/** Building the legend. */
export class Legend {
  /** Each of `curves` over `signals`, as the drawing of `subjects` has them. */
  public static each(
    curves: readonly Curve[],
    signals: readonly Signal[],
    subjects: Subjects,
    lacking: ReadonlyMap<string, string> = new Map(),
  ): LegendEntry[] {
    return curves.map((curve): LegendEntry => {
      const signal = subjects.signal(curve, signals);
      const absent = subjects.has(curve) ? "not in this result" : "removed from the drawing";
      const lack = lacking.get(Curves.key(curve)) ?? absent;
      return { curve, name: subjects.name(curve), signal, missing: signal === undefined ? lack : undefined };
    });
  }

  /** The entries the legend lists: each curve, and a family as one. */
  public static entries(
    curves: readonly Curve[],
    signals: readonly Signal[],
    subjects: Subjects,
    lacking: ReadonlyMap<string, string> = new Map(),
  ): LegendEntry[] {
    const all = Legend.each(curves, signals, subjects, lacking);
    const ends = Family.ends(all.map((entry) => entry.signal));
    const members = all.filter((entry) => entry.signal?.varied !== undefined);
    const [first] = members;
    if (first === undefined || ends === undefined) {
      return all;
    }
    const family = { curves: members.map((entry) => entry.curve), ends };
    const values = `${Quantity.written(ends[0], "")} to ${Quantity.written(ends[1], "")}`;
    const name = `${String(members.length)} curves, ${values}`;
    const one = { curve: first.curve, name, signal: undefined, missing: undefined, family };
    return all.flatMap((entry) => (entry === first ? [one] : members.includes(entry) ? [] : [entry]));
  }
}
