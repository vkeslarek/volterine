/** One axis of a plot: the range it shows, linear or logarithmic, where a value falls in it and where its ticks are. */

import { Quantity } from "../model/Quantity";

/** A range of values. */
export interface Range {
  readonly from: number;
  readonly to: number;
}

/** A mark of an axis. */
export interface Tick {
  readonly value: number;
  /** Where it falls, from 0 at the start of the axis to 1 at its end. */
  readonly share: number;
  readonly label: string;
}

/** The prefixes ticks are written with, the largest first. */
const PREFIXES: readonly (readonly [number, string])[] = [
  [1e9, "G"],
  [1e6, "M"],
  [1e3, "k"],
  [1, ""],
  [1e-3, "m"],
  [1e-6, "µ"],
  [1e-9, "n"],
  [1e-12, "p"],
  [1e-15, "f"],
];

/** The narrowest range that is shown, as a share of the size of its values: beyond it doubles give no new places. */
const NARROWEST = 1e-12;

/** A range shown along an axis. */
export class AxisScale implements Range {
  /** The value at the start. */
  public readonly from: number;
  /** The value at the end. */
  public readonly to: number;
  /** Whether equal lengths are equal ratios. */
  public readonly logarithmic: boolean;

  /** The range `range`, logarithmic when asked and when it can be. */
  public constructor(range: Range, logarithmic = false) {
    this.from = range.from;
    this.to = range.to;
    this.logarithmic = logarithmic && AxisScale.holdsLogarithm(range);
  }

  /** Whether a range may be drawn logarithmic: zero and below have no logarithm. */
  public static holdsLogarithm(range: Range): boolean {
    return range.from > 0 && range.to > 0;
  }

  /**
   * The range that shows values from `low` to `high` with room around them. A constant curve, to the noise of the
   * solution, is scaled around its value, and a constant zero from -1 to 1.
   */
  public static around(low: number, high: number, logarithmic = false): AxisScale {
    if (!(low <= high)) {
      return new AxisScale({ from: -1, to: 1 });
    }
    if (logarithmic && low > 0) {
      const room = high > low * 1.000001 ? (high / low) ** 0.06 : 2;
      return new AxisScale({ from: low / room, to: high * room }, true);
    }
    const size = Math.max(Math.abs(low), Math.abs(high));
    const flat = high - low <= size * 1e-6 || size < 1e-15;
    const room = flat ? (size < 1e-15 ? 1 : size * 0.1) : (high - low) * 0.08;
    return new AxisScale({ from: low - room, to: high + room });
  }

  /** Where `value` falls, from 0 at the start to 1 at the end. */
  public share(value: number): number {
    if (this.logarithmic) {
      return Math.log(value / this.from) / Math.log(this.to / this.from);
    }
    return (value - this.from) / (this.to - this.from);
  }

  /** The value that falls at `share`. */
  public value(share: number): number {
    if (this.logarithmic) {
      return this.from * (this.to / this.from) ** share;
    }
    return this.from + (this.to - this.from) * share;
  }

  /** The part of the axis from `start` to `end`, both shares of it, in either order. */
  public between(start: number, end: number): AxisScale {
    const range = { from: this.value(Math.min(start, end)), to: this.value(Math.max(start, end)) };
    return this.holding(range);
  }

  /** Zoomed by `factor` about the value at `share`: above 1 shows less. */
  public zoomedAt(share: number, factor: number): AxisScale {
    return this.between(share - share / factor, share + (1 - share) / factor);
  }

  /** Moved by `shares` of its length: the values move towards the start. */
  public panned(shares: number): AxisScale {
    return this.between(shares, 1 + shares);
  }

  /** Whether two axes show one range in one way. */
  public same(other: AxisScale): boolean {
    return this.from === other.from && this.to === other.to && this.logarithmic === other.logarithmic;
  }

  /** At most about `count` ticks, written as quantities of `unit` when one is given. */
  public ticks(count: number, unit = ""): Tick[] {
    const ticks = this.marks(count);
    return unit === "" ? ticks : AxisScale.written(ticks, unit);
  }

  /** Ticks with their unit and prefix, with as many digits as tell the nearest two apart. */
  private static written(ticks: Tick[], unit: string): Tick[] {
    const size = Math.max(...ticks.map((tick) => Math.abs(tick.value)));
    const nearest = Math.min(...ticks.slice(1).map((tick, place) => tick.value - (ticks[place]?.value ?? 0)));
    const needed = Math.ceil(Math.log10(size / nearest)) + 1;
    const digits = Math.min(12, Number.isFinite(needed) ? Math.max(4, needed) : 4);
    return ticks.map((tick) => ({ ...tick, label: Quantity.written(tick.value, unit, digits) }));
  }

  /** At most about `count` ticks. */
  private marks(count: number): Tick[] {
    if (this.logarithmic) {
      const decades = this.decades(count);
      if (decades.length >= 2) {
        return decades;
      }
    }
    return this.even(count);
  }

  /** A range that may be shown; one too narrow or not finite leaves the axis as it is. */
  private holding(range: Range): AxisScale {
    const size = Math.max(Math.abs(range.from), Math.abs(range.to));
    const wide = range.to - range.from > size * NARROWEST && range.to - range.from > 1e-30;
    const finite = Number.isFinite(range.from) && Number.isFinite(range.to);
    return wide && finite ? new AxisScale(range, this.logarithmic) : this;
  }

  /** Ticks at the powers of ten, and at 2 and 5 between them when there is room. */
  private decades(count: number): Tick[] {
    const first = Math.floor(Math.log10(this.from));
    const last = Math.ceil(Math.log10(this.to));
    const stride = Math.max(1, Math.ceil((last - first) / count));
    const marks = last - first <= count / 3 ? [1, 2, 5] : [1];
    const ticks: Tick[] = [];
    for (let power = first; power <= last; power += stride) {
      for (const mark of marks) {
        const value = mark * 10 ** power;
        if (value >= this.from * 0.999999 && value <= this.to * 1.000001) {
          ticks.push({ value, share: this.share(value), label: Quantity.written(value, "").replace(" ", "") });
        }
      }
    }
    return ticks;
  }

  /** Ticks a round step apart, written with as many digits as tell them apart. */
  private even(count: number): Tick[] {
    const rough = (this.to - this.from) / Math.max(1, count);
    const power = 10 ** Math.floor(Math.log10(rough));
    const step = power * ([1, 2, 5].find((mark) => mark * power >= rough) ?? 10);
    const size = Math.max(Math.abs(this.from), Math.abs(this.to));
    const [unit, prefix] = PREFIXES.find(([unit]) => size >= unit) ?? [1e-15, "f"];
    const digits = Math.min(12, Math.max(0, -Math.floor(Math.log10(step / unit) + 1e-9)));
    const ticks: Tick[] = [];
    for (let place = Math.ceil(this.from / step - 1e-6); place * step <= this.to + step * 1e-6; place += 1) {
      // Adding zero turns a rounded -0 into 0.
      const value = place * step + 0;
      const written = value === 0 ? "0" : `${(value / unit).toFixed(digits)}${prefix}`;
      ticks.push({ value, share: this.share(value), label: written });
      if (ticks.length > 4 * count) {
        break;
      }
    }
    return ticks;
  }
}
