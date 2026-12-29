/** The measurements a list offers of one curve of a plot. */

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

/** Making the list. */
export class Picking {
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
