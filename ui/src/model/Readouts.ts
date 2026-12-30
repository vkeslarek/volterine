/** What each curve of a plot reads at the two cursors. */

import { Curves } from "./Curve";
import { FastWords, type FastMark } from "./FastWords";
import type { Cursor, PlotState } from "./Plot";
import { PlotLayout, type Drawn, type Frame } from "./PlotLayout";
import { CursorFacts, type CurveReading } from "./Readings";

/** Gathering readings. */
export class Readouts {
  /** What a reading says of a digital signal; nothing of an analog one. */
  public static level({ curve, signal }: Pick<Drawn, "curve" | "signal">): Pick<CurveReading, "level"> {
    return signal.bits === undefined ? {} : { level: { bits: signal.bits, form: curve.form, states: signal.states } };
  }

  /** The value of the curve a marker stands on, as the first pane of the plot writes it. */
  public static marked(
    marker: Cursor,
    frames: readonly Frame[],
    values: ReadonlyMap<number, number>,
    fast?: FastMark,
  ): string {
    const drawn = frames.flatMap((frame) => frame.drawn).find((each) => Curves.same(each.curve, marker.curve));
    if (drawn === undefined) {
      return "—";
    }
    const value = PlotLayout.shown(drawn.shownAs, values.get(drawn.column) ?? Number.NaN);
    const level = Readouts.level(drawn);
    const written = CursorFacts.read(value, { unit: drawn.unit, ...level });
    // A logic level is read at an instant a fast run lands on: it is no number that was not checked.
    return "level" in level ? written : FastWords.about(written, fast);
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
        const holds = (which: "a" | "b") => {
          const cursor = plot[which];
          // A cursor of a Bode plot stands on the magnitude: its pane is the first. A track is a pane of its own.
          return (
            (place === 0 || frame.kind === "track") && cursor !== undefined && Curves.same(cursor.curve, drawn.curve)
          );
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
          holdsA: holds("a"),
          holdsB: holds("b"),
          ...Readouts.level(drawn),
        };
      }),
    );
  }
}
