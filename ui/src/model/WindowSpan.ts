/** What a plot asks of the core for a view, so that moving a view along asks nothing while what is held covers it. */

import type { AxisScale, Range } from "../plot/AxisScale";

/** How far beside a view, in widths of it, a view being moved along is asked. */
const BESIDE = 1;
/** What two shares of a view may differ by and be the same: rounding. */
const SLACK = 1e-6;

/** The range and the columns of pixels of one request of a window. */
export class WindowSpan {
  public readonly from: number;
  public readonly to: number;
  public readonly logarithmic: boolean;
  /** Columns of pixels over the whole of it. */
  public readonly pixels: number;
  /** The view it was asked for, and its columns of pixels. */
  private readonly view: Range;
  private readonly shown: number;

  private constructor(view: AxisScale, shown: number, beside: number) {
    this.from = beside === 0 ? view.from : view.value(-beside);
    this.to = beside === 0 ? view.to : view.value(1 + beside);
    this.logarithmic = view.logarithmic;
    this.pixels = shown * (1 + 2 * beside);
    this.view = { from: view.from, to: view.to };
    this.shown = shown;
  }

  /**
   * What to ask for the view `x` of `pixels` columns when `held` was asked last: `held` itself while it has all of the
   * view in the same detail; the view alone when its width or detail changed or nothing of it is held; and, when it moved
   * along, a view's width more on each side.
   */
  public static next(held: WindowSpan | undefined, x: AxisScale, pixels: number): WindowSpan {
    if (held === undefined || held.shown !== pixels || held.logarithmic !== x.logarithmic) {
      return new WindowSpan(x, pixels, 0);
    }
    const width = x.share(held.view.to) - x.share(held.view.from);
    if (Math.abs(width - 1) > SLACK) {
      return new WindowSpan(x, pixels, 0);
    }
    const [first, last] = [x.share(held.from), x.share(held.to)];
    if (first <= SLACK && last >= 1 - SLACK) {
      return held;
    }
    // A view with nothing of what is held was jumped to: more beside it would be read for nothing.
    return new WindowSpan(x, pixels, first < 1 && last > 0 ? BESIDE : 0);
  }
}
