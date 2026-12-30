/** What a plot asks of the core for a view, so that moving a view along asks nothing while what is held covers it. */

import { AxisScale, type Range } from "../plot/AxisScale";

/** The most columns of pixels the core divides a window into. */
const MOST = 8192;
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

  /** The window of the view `view` of `shown` columns with `beside` more, of the same width, on each side. */
  private constructor(view: AxisScale, shown: number, beside: number) {
    this.from = beside === 0 ? view.from : view.value(-beside / shown);
    this.to = beside === 0 ? view.to : view.value(1 + beside / shown);
    this.logarithmic = view.logarithmic;
    this.pixels = shown + 2 * beside;
    this.view = { from: view.from, to: view.to };
    this.shown = shown;
  }

  /** The window of the view `x` alone. */
  public static alone(x: AxisScale, pixels: number): WindowSpan {
    return new WindowSpan(x, pixels, 0);
  }

  /** Whether this is the view `x` alone, whose columns of pixels are those of the screen. */
  public only(x: AxisScale): boolean {
    return x.same(new AxisScale(this, this.logarithmic));
  }

  /**
   * What to ask for the view `x` of `pixels` columns when `held` was asked last: `held` itself while it has all of the
   * view, in the same detail or in less than twice as coarse a one after a zoom in; the view alone when its width or
   * detail changed otherwise or nothing of it is held; and, when it moved
   * along, a view's width more on each side, or as much of it as the core gives in that detail.
   */
  public static next(held: WindowSpan | undefined, x: AxisScale, pixels: number): WindowSpan {
    if (held === undefined || held.shown !== pixels || held.logarithmic !== x.logarithmic) {
      return WindowSpan.alone(x, pixels);
    }
    // The view it was asked for is this many times as wide as the one wanted: above 1 it has been zoomed in since.
    const width = x.share(held.view.to) - x.share(held.view.from);
    const [first, last] = [x.share(held.from), x.share(held.to)];
    const covered = first <= SLACK && last >= 1 - SLACK;
    // While a zoom in turns, what is held is drawn stretched until it is half as fine as the screen; at rest the view
    // is asked for alone.
    if (Math.abs(width - 1) > SLACK) {
      return covered && width > 1 && width < 2 - SLACK ? held : WindowSpan.alone(x, pixels);
    }
    if (covered) {
      return held;
    }
    const beside = Math.max(0, Math.min(pixels, Math.floor((MOST - pixels) / 2)));
    // A view with nothing of what is held was jumped to: more beside it would be read for nothing.
    return new WindowSpan(x, pixels, first < 1 && last > 0 ? beside : 0);
  }
}
