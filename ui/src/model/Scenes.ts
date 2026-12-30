/** The picture of a plot that is taken out: what is drawn with the names, marks and measurements it shows. */

import { FastWords, type FastMark } from "./FastWords";
import type { Picture, Side } from "../plot/Picture";
import type { Scene } from "../plot/VectorPainter";
import type { Answered } from "./Computed";
import { Curves } from "./Curve";
import type { LegendEntry } from "./Legend";
import { Measures } from "./Measures";
import type { Mark } from "./Overlay";
import type { PlotState } from "./Plot";
import { CursorFacts } from "./Readings";
import type { Subjects } from "./Subjects";

/** What a picture is made of. */
interface Seen {
  readonly picture: Picture;
  readonly surface: string;
  readonly colours: readonly string[];
  readonly legend: readonly LegendEntry[];
  /** The side each curve is read on, by its key, where a pane has two axes. */
  readonly sides: ReadonlyMap<string, Side>;
  readonly marks: readonly Mark[];
  readonly notes: readonly string[];
}

/** Making scenes. */
export class Scenes {
  /** The scene of what is seen: the curves that are drawn, each named in its colour. */
  public static of({ picture, surface, colours, legend, sides, marks, notes }: Seen): Scene {
    const named = legend
      .filter((entry) => entry.signal !== undefined)
      .map((entry) => ({
        name: entry.name,
        colour: colours[entry.curve.colour % colours.length] ?? "gray",
        side: sides.get(Curves.key(entry.curve)),
      }));
    return { picture, background: surface, legend: named, marks, notes };
  }

  /** A line for each measurement of the plot with its value, or why it has none. */
  public static notes(
    plot: PlotState,
    answers: ReadonlyMap<number, Answered>,
    subjects: Subjects,
    fast?: FastMark,
  ): string[] {
    return plot.measures.map((measure) => {
      const answer = answers.get(measure.id);
      const said =
        answer?.kind === "number"
          ? FastWords.about(CursorFacts.written(answer.value, answer.unit), fast)
          : CursorFacts.lack(answer);
      const note = answer?.kind === "number" && answer.note !== undefined ? ` (${answer.note})` : "";
      return `${Measures.text(measure, subjects)} = ${said}${note}`;
    });
  }
}
