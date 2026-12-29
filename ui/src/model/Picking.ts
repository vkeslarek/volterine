/** The measurements the list of a plot offers, curve by curve. */

import { Curves, type CurveName } from "./Curve";
import type { FunctionEntry } from "./Computed";
import type { Asked } from "./Measures";
import type { Subjects } from "./Subjects";

/** One line of the list. */
export interface Choice {
  readonly key: string;
  readonly title: string;
  readonly asked: Asked;
}

/** The lines of one curve. */
export interface Group {
  readonly key: string;
  readonly title: string;
  readonly choices: readonly Choice[];
}

/** Making the list. */
export class Picking {
  /** The last line of the list, which opens the field of a formula. */
  public static readonly FORMULA = { key: "formula", title: "A formula…" } as const;

  /** The one list: what can be measured on each curve of `curves`, with keys that are its own. */
  public static list(functions: readonly FunctionEntry[], curves: readonly CurveName[], subjects: Subjects): Group[] {
    return curves.map((curve, place) => ({
      key: Curves.key(curve),
      title: subjects.name(curve),
      choices: Picking.choices(functions, curves, curve, subjects).map((choice) => ({
        ...choice,
        key: `${String(place)} ${choice.key}`,
      })),
    }));
  }

  /**
   * The measurements of `curve`: one for each function of one curve, and one for each other curve of `curves` with a
   * function of two. A function that asks a number asks none here: the field takes it, typed.
   */
  public static choices(
    functions: readonly FunctionEntry[],
    curves: readonly CurveName[],
    curve: CurveName,
    subjects: Subjects,
  ): Choice[] {
    const others = curves.filter((each) => !Curves.same(each, curve));
    return functions
      .filter((each) => each.required === 0)
      .flatMap((each): Choice[] => {
        const asked = (on: readonly CurveName[]): Asked => ({
          kind: "picked",
          name: each.name,
          curves: on,
          numbers: [],
        });
        if (each.curves === 1) {
          return [{ key: each.name, title: each.title, asked: asked([curve]) }];
        }
        return others.map((other) => ({
          key: `${each.name} ${Curves.key(other)}`,
          title: `${each.title}: ${subjects.name(other)}`,
          asked: asked([curve, other]),
        }));
      });
  }
}
