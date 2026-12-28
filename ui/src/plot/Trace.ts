/** What a view sees of one curve: its rows when they are few, else the least and the greatest of each column of pixels. */

import type { AxisScale, Range } from "./AxisScale";

/** The rows of a range. */
export interface Samples {
  readonly kind: "samples";
  readonly x: Float64Array;
  readonly y: Float64Array;
}

/** The least and the greatest of each of the columns that divide a range. */
export interface Columns {
  readonly kind: "columns";
  /** The range the columns divide, evenly in the logarithm of the scale when it says so. */
  readonly span: Range & { readonly logarithmic: boolean };
  readonly least: Float64Array;
  readonly greatest: Float64Array;
}

/** One curve as fetched. */
export type Trace = Samples | Columns;

/** The answers of the core read as traces, and what is read of them. */
export class Traces {
  /**
   * The traces of the answer of a window over `span`: `0, n, x..., y...` or `1, columns, least..., greatest..., ...`,
   * one for each column asked for.
   */
  public static read(numbers: Float64Array, curves: number, span: Columns["span"]): Trace[] {
    const [kind, count = 0] = numbers;
    const slice = (place: number): Float64Array => numbers.subarray(2 + place * count, 2 + (place + 1) * count);
    return Array.from({ length: curves }, (_, curve): Trace => {
      if (kind === 0) {
        return { kind: "samples", x: slice(0), y: slice(1 + curve) };
      }
      return { kind: "columns", span, least: slice(2 * curve), greatest: slice(2 * curve + 1) };
    });
  }

  /** `trace` with `change` applied to every value: it must grow with the value, so that least stays least. */
  public static mapped(trace: Trace, change: (value: number) => number): Trace {
    if (trace.kind === "samples") {
      return { ...trace, y: trace.y.map(change) };
    }
    return { ...trace, least: trace.least.map(change), greatest: trace.greatest.map(change) };
  }

  /** The least and the greatest value of `trace` that falls in the view of `x`; above each other when none does. */
  public static reach(trace: Trace, x: AxisScale): [number, number] {
    let least = Infinity;
    let greatest = -Infinity;
    const take = (low: number, high: number): void => {
      least = low < least ? low : least;
      greatest = high > greatest ? high : greatest;
    };
    if (trace.kind === "samples") {
      trace.y.forEach((value, place) => {
        const at = trace.x[place] ?? Number.NaN;
        if (at >= x.from && at <= x.to && Number.isFinite(value)) {
          take(value, value);
        }
      });
    } else {
      const { from, to, logarithmic } = trace.span;
      const count = trace.least.length;
      const first = Traces.column(x.from, from, to, logarithmic, count);
      const last = Traces.column(x.to, from, to, logarithmic, count);
      for (let place = Math.max(0, Math.floor(first)); place < Math.min(count, Math.ceil(last)); place += 1) {
        const low = trace.least[place] ?? Number.NaN;
        const high = trace.greatest[place] ?? Number.NaN;
        // A column that holds a zero in decibels reaches down without end: its greatest value still counts.
        if (Number.isFinite(high)) {
          take(Number.isFinite(low) ? low : high, high);
        }
      }
    }
    return [least, greatest];
  }

  /** The place among `count` columns of the range `from` to `to` where `value` falls. */
  private static column(value: number, from: number, to: number, logarithmic: boolean, count: number): number {
    const share = logarithmic ? Math.log(value / from) / Math.log(to / from) : (value - from) / (to - from);
    return share * count;
  }
}
