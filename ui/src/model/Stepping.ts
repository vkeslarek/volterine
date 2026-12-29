/** The cursors on digital signals: they step from edge to edge and stand on an edge they are left near. */

import { Curves } from "./Curve";
import type { Cursor, PlotState } from "./Plot";
import type { Drawn, Frame } from "./PlotLayout";
import type { ResultSummary } from "./ResultAnswers";
import { Levels } from "./Levels";
import type { Results } from "./Results";

/** Which change of a level is asked for. */
export type Toward = "next" | "previous" | "nearest";

/** How near an edge, in pixels, a cursor takes it. */
export const SNAP = 8;

/** Finding edges. */
export class Stepping {
  /** The digital signal that `cursor` stands on; none for an analog curve. */
  public static level(cursor: Cursor | undefined, frames: readonly Frame[]): Drawn | undefined {
    if (cursor === undefined) {
      return undefined;
    }
    const drawn = frames.flatMap((frame) => frame.drawn);
    return drawn.find((each) => each.signal.bits !== undefined && Curves.same(each.curve, cursor.curve));
  }

  /** The cursors of `plot` that stand on digital signals. */
  public static cursors(plot: PlotState, frames: readonly Frame[]): ("a" | "b")[] {
    return (["a", "b"] as const).filter((which) => Stepping.level(plot[which], frames) !== undefined);
  }

  /** The digital signals of `frames`. */
  public static levels(frames: readonly Frame[]): Drawn[] {
    return frames.flatMap((frame) => frame.drawn).filter((each) => each.signal.bits !== undefined);
  }

  /**
   * A line for each digital signal that changed more than once at the instant of cursor `name`: all it passed through,
   * `passed` holding the values of each of `levels` there.
   */
  public static told(name: string, levels: readonly Drawn[], passed: readonly (readonly number[])[]): string[] {
    return levels.flatMap(({ name: called, curve, signal }, place) => {
      const values = passed[place] ?? [];
      const written = values.map((value) => Levels.written(value, signal.bits ?? 1, curve.form, signal.states));
      return values.length > 2 ? [`${called} at ${name}: ${written.join(" → ")}`] : [];
    });
  }

  /** The place of the edge `toward` from `cursor`, when it stands on a digital signal that has one. */
  public static async found(
    results: Results,
    where: { readonly directory: string; readonly summary: ResultSummary; readonly frames: readonly Frame[] },
    cursor: Cursor | undefined,
    toward: Toward,
    within = 0,
  ): Promise<number | undefined> {
    const drawn = Stepping.level(cursor, where.frames);
    if (cursor === undefined || drawn === undefined) {
      return undefined;
    }
    const asked = { column: drawn.column, at: cursor.at, toward, within };
    return results.edge(where.directory, where.summary, asked);
  }
}
