/** What each curve of a plot reads at the two cursors. */

import { Curves } from "./Curve";
import type { PlotState } from "./Plot";
import { PlotLayout, type Frame } from "./PlotLayout";
import type { CurveReading } from "./Readings";

/** Gathering readings. */
export class Readouts {
  /** A reading for each curve of each pane, from the values by column at cursor A and at cursor B. */
  public static curves(
    plot: PlotState,
    frames: readonly Frame[],
    atA: ReadonlyMap<number, number>,
    atB: ReadonlyMap<number, number>,
  ): CurveReading[] {
    return frames.flatMap((frame, place) =>
      frame.drawn.map((drawn) => {
        const value = (values: ReadonlyMap<number, number>) =>
          PlotLayout.shown(frame.kind, values.get(drawn.column) ?? Number.NaN);
        const holds = (which: "a" | "b") => {
          const cursor = plot[which];
          // A cursor of a Bode plot stands on the magnitude: its pane is the first.
          return place === 0 && cursor !== undefined && Curves.same(cursor.curve, drawn.curve);
        };
        return {
          name: drawn.curve.name,
          unit: drawn.unit,
          colour: drawn.curve.colour,
          a: value(atA),
          b: value(atB),
          holdsA: holds("a"),
          holdsB: holds("b"),
        };
      }),
    );
  }
}
