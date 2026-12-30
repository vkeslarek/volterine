/** The panel of the readings at the side of a plot: when it is folded, and the line of each measurement. */

import { FastWords, type FastMark } from "./FastWords";
import type { Answered, FunctionEntry } from "./Computed";
import { Measures, type Measure } from "./Measures";
import type { PlotState } from "./Plot";
import { CursorFacts } from "./Readings";
import type { Subjects } from "./Subjects";

/** One reading: "name value". */
export interface PanelLine {
  readonly name: string;
  /** What asks for it, said when pointed at. */
  readonly title: string;
  readonly value: string;
  /** Said before the value; empty of a run that is exact. */
  readonly mark: string;
  /** Whether the value is a number, or why there is none. */
  readonly known: boolean;
  readonly note: string | undefined;
}

/** What the person did with the panel, and whether it had anything to read then. */
export interface Folding {
  readonly empty: boolean;
  readonly folded: boolean;
}

/** The rules of the panel. */
export class ReadingsPanel {
  /** Whether `plot` has no cursor, marker or measurement to read. */
  public static empty({ a, b, markers, measures }: Pick<PlotState, "a" | "b" | "markers" | "measures">): boolean {
    return a === undefined && b === undefined && markers.length === 0 && measures.length === 0;
  }

  /**
   * Whether the panel of a plot that is `empty` or not is folded: an empty one is, and the first reading opens it. What
   * the person did holds until the plot goes from one to the other.
   */
  public static folded(empty: boolean, chosen?: Folding): boolean {
    return chosen?.empty === empty ? chosen.folded : empty;
  }

  /** The line of `measure`: its function and its curves by name, or the formula typed. */
  public static line(
    measure: Measure,
    answer: Answered | undefined,
    subjects: Subjects,
    functions: readonly FunctionEntry[],
    fast?: FastMark,
  ): PanelLine {
    const title = Measures.text(measure, subjects);
    const { asked } = measure;
    const name =
      asked.kind === "typed"
        ? asked.text
        : [
            functions.find((each) => each.name === asked.name)?.title ?? asked.name,
            asked.curves.map((curve) => subjects.name(curve)).join(", "),
          ].join(" ");
    const known = answer?.kind === "number";
    const value = known
      ? FastWords.about(CursorFacts.written(answer.value, answer.unit), fast)
      : CursorFacts.lack(answer);
    return { name, title, value, mark: "", known, note: known ? answer.note : undefined };
  }
}
