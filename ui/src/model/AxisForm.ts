/** An axis of a plot typed as text. */

import type { PanePicture } from "../plot/Picture";
import type { PlotState } from "./Plot";
import { PlotGestures, type Zone } from "./PlotGestures";
import { Quantity } from "./Quantity";

/** The axis of a pane that is typed. */
export type AxisSide = Exclude<Zone, "frame">;

/** A range as typed. */
export interface TypedRange {
  readonly from: number;
  readonly to: number;
  readonly logarithmic: boolean;
}

/** Reading and writing the form of an axis. */
export class AxisForm {
  /** What the form starts with: the range that shows. */
  public static of(pane: PanePicture | undefined, side: AxisSide) {
    const axis = side === "x" ? pane?.x : pane?.[side]?.scale;
    if (pane === undefined || axis === undefined) {
      return undefined;
    }
    const unit = side === "x" ? "" : (pane[side]?.title ?? "");
    const text = (value: number) => String(Number(value.toPrecision(6)));
    return { from: text(axis.from), to: text(axis.to), logarithmic: axis.logarithmic, unit };
  }

  /** The range typed, or why it is refused. */
  public static read(from: string, to: string, logarithmic: boolean): TypedRange | string {
    const [low, high] = [Quantity.read(from), Quantity.read(to)];
    if (low === undefined || high === undefined) {
      return "Type numbers, such as -1, 2.5u or 10k.";
    }
    if (!(low < high)) {
      return "“from” must be below “to”.";
    }
    const refusal = logarithmic ? PlotGestures.refusedLogarithm(low, high) : undefined;
    return refusal ?? { from: low, to: high, logarithmic };
  }

  /** `plot` with the axis of `side`, whose unit is `unit`, set to `typed`. */
  public static applied(plot: PlotState, side: AxisSide, unit: string, typed: TypedRange): PlotState {
    const range = { from: typed.from, to: typed.to };
    if (side === "x") {
      return { ...plot, x: range, logarithmicX: typed.logarithmic, typed: { ...plot.typed, x: range } };
    }
    const others = plot.logarithmicY.filter((each) => each !== unit);
    const logarithmicY = typed.logarithmic ? [...others, unit] : others;
    const { [unit]: taken, ...cut } = plot.cut;
    return {
      ...plot,
      y: { ...plot.y, [unit]: range },
      cut: taken === undefined ? plot.cut : cut,
      typed: { ...plot.typed, [unit]: range },
      logarithmicY,
    };
  }
}
