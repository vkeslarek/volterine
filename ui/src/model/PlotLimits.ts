/**
 * How far the pointer may take the axes of a plot: zooming out stops at the data, panning keeps some of it in sight and
 * zooming in stops where numbers no longer tell points apart. A range a person typed beyond the data stays theirs.
 */

import { AxisScale, type Range } from "../plot/AxisScale";

/** Where the data of a plot is, with its margin: along the scale, and on the axis of each unit. */
export interface Extents {
  readonly x: Range | undefined;
  readonly y: Readonly<Partial<Record<string, Range>>>;
  /** The middle of what each axis shows without its peaks: what a step of zoom holds in place. */
  readonly body: Readonly<Partial<Record<string, number>>>;
  /** Which of these are drawn logarithmic: the scale, and the axes of these units. */
  readonly logarithmic?: { readonly x: boolean; readonly y: readonly string[] };
}

/** How a gesture moves an axis. */
export type Motion = "zoom" | "pan";

/** The narrowest range, as a share of the size of its values and of the data's length. */
const FINEST = 1e-9;
/** The share of the view that data keeps under a pan. */
const KEPT = 0.2;
/** The room left beside the ends of the scale's data, as a share of its length. */
const BESIDE = 0.02;

/** A range in the places of its axis: the values, or their logarithms. */
interface Places {
  readonly from: number;
  readonly to: number;
}

/** Holding axes within reach of their data. */
export class PlotLimits {
  /** Nothing known of the data: only the narrowest range holds. */
  public static readonly NONE: Extents = { x: undefined, y: {}, body: {} };

  /** The range of the scale from `from` to `to`, with room beside it. */
  public static beside(from: number, to: number, logarithmic: boolean): Range {
    const scale = new AxisScale({ from, to }, logarithmic);
    return { from: scale.value(-BESIDE), to: scale.value(1 + BESIDE) };
  }

  /**
   * The scale `next` that a gesture asks of an axis now at `current`, held within reach of `data`. What `current`
   * already shows beyond the data is left, never widened.
   */
  public static held(current: AxisScale, next: AxisScale, data: Range | undefined, motion: Motion): AxisScale {
    const { logarithmic } = current;
    const now = PlotLimits.places(current, logarithmic);
    const asked = PlotLimits.places(next, logarithmic);
    const whole = data === undefined ? undefined : PlotLimits.places(data, logarithmic);
    const kept = motion === "pan" ? PlotLimits.moved(now, asked, whole) : PlotLimits.sized(now, asked, whole);
    if (kept === asked) {
      return next;
    }
    const value = (place: number) => (logarithmic ? 10 ** place : place);
    return new AxisScale({ from: value(kept.from), to: value(kept.to) }, logarithmic);
  }

  /** A zoom: no wider than the data, no narrower than numbers tell apart. */
  private static sized(now: Places, asked: Places, whole: Places | undefined): Places {
    const nowWide = now.to - now.from;
    const askedWide = asked.to - asked.from;
    const floor = Math.min(nowWide, PlotLimits.finest(now, whole));
    if (askedWide < floor) {
      const middle = (asked.from + asked.to) / 2;
      return { from: middle - floor / 2, to: middle + floor / 2 };
    }
    if (whole === undefined || askedWide <= nowWide) {
      return asked;
    }
    const wholeWide = whole.to - whole.from;
    // At the full width, the data as a whole; a view typed wider than that stays.
    if (askedWide >= wholeWide && nowWide <= wholeWide) {
      return whole;
    }
    const wide = Math.min(askedWide, Math.max(wholeWide, nowWide));
    const lowest = Math.min(whole.from, now.from);
    const highest = Math.max(whole.to, now.to);
    const from = Math.min(Math.max(asked.from + (askedWide - wide) / 2, lowest), highest - wide);
    return from === asked.from && wide === askedWide ? asked : { from, to: from + wide };
  }

  /** A pan: a part of the view keeps data in it. */
  private static moved(now: Places, asked: Places, whole: Places | undefined): Places {
    if (whole === undefined) {
      return asked;
    }
    const wide = asked.to - asked.from;
    const kept = Math.min(KEPT * wide, whole.to - whole.from);
    const lowest = Math.min(whole.from + kept - wide, now.from);
    const highest = Math.max(whole.to - kept, now.from);
    const from = Math.min(Math.max(asked.from, lowest), highest);
    return from === asked.from ? asked : { from, to: from + wide };
  }

  /** The narrowest width about `now`. */
  private static finest(now: Places, whole: Places | undefined): number {
    const size = Math.max(Math.abs(now.from), Math.abs(now.to));
    const length = whole === undefined ? 0 : whole.to - whole.from;
    return Math.max(size * FINEST, length * FINEST, 1e-30);
  }

  /**
   * `range` brought back inside `limits`: itself when it is within them, moved there at the same width when it fits, and
   * none when it is as wide as they are.
   */
  public static inside(range: Range | undefined, limits: Range | undefined, logarithmic: boolean): Range | undefined {
    if (range === undefined || limits === undefined) {
      return range;
    }
    const log = logarithmic && AxisScale.holdsLogarithm(range) && AxisScale.holdsLogarithm(limits);
    const view = PlotLimits.places(range, log);
    const whole = PlotLimits.places(limits, log);
    const slack = (whole.to - whole.from) * 1e-9;
    if (view.from >= whole.from - slack && view.to <= whole.to + slack) {
      return range;
    }
    const wide = view.to - view.from;
    if (wide >= whole.to - whole.from) {
      return undefined;
    }
    const from = Math.min(Math.max(view.from, whole.from), whole.to - wide);
    const value = (place: number) => (log ? 10 ** place : place);
    return { from: value(from), to: value(from + wide) };
  }

  /** The narrowest width of `scale`, as a share of which a gesture may not magnify it past. */
  public static magnifiable(scale: AxisScale): number {
    const { from, to } = PlotLimits.places(scale, scale.logarithmic);
    return Math.max(1, (to - from) / PlotLimits.finest({ from, to }, undefined));
  }

  /** A range in the places of its axis; an end without a logarithm is taken far under the other. */
  private static places({ from, to }: Range, logarithmic: boolean): Places {
    if (!logarithmic) {
      return { from, to };
    }
    const top = Math.log10(to);
    return { from: from > 0 ? Math.log10(from) : top - 12, to: top };
  }
}
