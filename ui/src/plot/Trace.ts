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

/** A point of a curve. */
export interface Passing {
  readonly at: number;
  readonly value: number;
}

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

  /**
   * The parts of a curve of rows that are in the view of `x`: its rows there and the points where its lines enter and
   * leave, straight as they are drawn. A value that is no number ends a part.
   */
  public static runs(trace: Samples, x: AxisScale): Passing[][] {
    const runs: Passing[][] = [];
    let run: Passing[] = [];
    const usable = (place: number) =>
      Number.isFinite(trace.y[place]) && Number.isFinite(x.share(trace.x[place] ?? Number.NaN));
    const point = (place: number): Passing => ({ at: trace.x[place] ?? 0, value: trace.y[place] ?? 0 });
    for (let place = 0; place < trace.y.length; place += 1) {
      if (!usable(place)) {
        continue;
      }
      const before = place > 0 && usable(place - 1);
      if (!before) {
        const share = x.share(trace.x[place] ?? 0);
        const lone = !(place + 1 < trace.y.length && usable(place + 1));
        if (lone && share >= 0 && share <= 1) {
          runs.push([point(place)]);
        }
        run = [];
        continue;
      }
      const part = Traces.within(point(place - 1), point(place), x);
      if (part === undefined) {
        run = [];
        continue;
      }
      const [from, to] = part;
      const end = run.at(-1);
      if (end?.at === from.at && end.value === from.value) {
        run.push(to);
      } else {
        run = [from, to];
        runs.push(run);
      }
    }
    return runs;
  }

  /** The least and the greatest value of `trace` that the view of `x` shows; above each other when none does. */
  public static reach(trace: Trace, x: AxisScale): [number, number] {
    let least = Infinity;
    let greatest = -Infinity;
    Traces.shown(trace, x, (low, high) => {
      least = low < least ? low : least;
      greatest = high > greatest ? high : greatest;
    });
    return [least, greatest];
  }

  /** Whether any of `trace` is in the view of `x` between the values of `y`. */
  public static seen(trace: Trace, x: AxisScale, y: Range): boolean {
    let seen = false;
    Traces.shown(trace, x, (low, high) => {
      seen ||= high >= y.from && low <= y.to;
    });
    return seen;
  }

  /** The least and the greatest number of the whole of `trace`; above each other when it has none. */
  public static extent(trace: Trace): [number, number] {
    let least = Infinity;
    let greatest = -Infinity;
    const lows = trace.kind === "samples" ? trace.y : trace.least;
    const highs = trace.kind === "samples" ? trace.y : trace.greatest;
    for (const value of lows) {
      least = Number.isFinite(value) && value < least ? value : least;
    }
    for (const value of highs) {
      greatest = Number.isFinite(value) && value > greatest ? value : greatest;
    }
    // A column that holds a zero in decibels has no least number: its greatest still counts.
    return [Math.min(least, greatest), greatest];
  }

  /** Hands to `take` the least and the greatest value of each stretch of `trace` in the view of `x`. */
  private static shown(trace: Trace, x: AxisScale, take: (low: number, high: number) => void): void {
    if (trace.kind === "samples") {
      for (const run of Traces.runs(trace, x)) {
        run.forEach(({ value }, place) => {
          const next = run[place + 1]?.value ?? value;
          take(Math.min(value, next), Math.max(value, next));
        });
      }
      return;
    }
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

  /** The part of the line from `one` to `other` that is within the view of `x`. */
  private static within(one: Passing, other: Passing, x: AxisScale): [Passing, Passing] | undefined {
    const first = x.share(one.at);
    const across = x.share(other.at) - first;
    let start = 0;
    let end = 1;
    if (across === 0) {
      if (first < 0 || first > 1) {
        return undefined;
      }
    } else {
      const [left, right] = [-first / across, (1 - first) / across];
      start = Math.max(0, Math.min(left, right));
      end = Math.min(1, Math.max(left, right));
    }
    if (start > end) {
      return undefined;
    }
    const at = (share: number): Passing => ({
      at: x.value(first + across * share),
      value: one.value + (other.value - one.value) * share,
    });
    return [start === 0 ? one : at(start), end === 1 ? other : at(end)];
  }

  /** The place among `count` columns of the range `from` to `to` where `value` falls. */
  private static column(value: number, from: number, to: number, logarithmic: boolean, count: number): number {
    const share = logarithmic ? Math.log(value / from) / Math.log(to / from) : (value - from) / (to - from);
    return share * count;
  }
}
