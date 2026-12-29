/** What each curve of a plot reads at the two cursors. */

import { Curves } from "./Curve";
import type { Cursor, PlotState } from "./Plot";
import { PlotLayout, type Frame } from "./PlotLayout";
import { CursorFacts, type CurveReading } from "./Readings";

/** Gathering readings. */
export class Readouts {
  /** The value of the curve a marker stands on, as the first pane of the plot writes it. */
  public static marked(marker: Cursor, frames: readonly Frame[], values: ReadonlyMap<number, number>): string {
    const [frame] = frames;
    const drawn = frame?.drawn.find((each) => Curves.same(each.curve, marker.curve));
    if (frame === undefined || drawn === undefined) {
      return "—";
    }
    return CursorFacts.written(
      PlotLayout.shown(drawn.shownAs, values.get(PlotLayout.told(drawn)) ?? Number.NaN),
      drawn.unit,
      drawn.signal.states,
      drawn.signal.bits,
    );
  }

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
          PlotLayout.shown(drawn.shownAs, values.get(drawn.column) ?? Number.NaN);
        const said = (values: ReadonlyMap<number, number>) =>
          PlotLayout.shown(drawn.shownAs, values.get(PlotLayout.told(drawn)) ?? Number.NaN);
        const holds = (which: "a" | "b") => {
          const cursor = plot[which];
          // A cursor of a Bode plot stands on the magnitude: its pane is the first.
          return place === 0 && cursor !== undefined && Curves.same(cursor.curve, drawn.curve);
        };
        return {
          key: `${Curves.key(drawn.curve)} ${drawn.unit}`,
          name: drawn.name,
          unit: drawn.unit,
          states: drawn.signal.states,
          bits: drawn.signal.bits,
          colour: drawn.curve.colour,
          a: value(atA),
          b: value(atB),
          saidA: said(atA),
          saidB: said(atB),
          holdsA: holds("a"),
          holdsB: holds("b"),
        };
      }),
    );
  }
}
