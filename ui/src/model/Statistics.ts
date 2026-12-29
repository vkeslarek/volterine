/** The histogram or scatter that the core counts, read and laid out in a box of 100 by 100. */

import type { Json } from "./Json";

/** The bins of a curve: the share of the scale in each. */
export interface Histogram {
  readonly kind: "histogram";
  readonly low: number;
  readonly high: number;
  readonly shares: readonly number[];
  readonly gaps: number;
}

/** One curve against another, with the least squares line where there is one. */
export interface Scatter {
  readonly kind: "scatter";
  readonly x: readonly number[];
  readonly y: readonly number[];
  readonly points: number;
  readonly line:
    { readonly slope: number; readonly intercept: number; readonly correlation: number | undefined } | undefined;
}

/** What a plot of statistics shows, or why there is nothing to show. */
export type Statistics = Histogram | Scatter | { readonly kind: "reason"; readonly text: string };

/** A bar of a histogram in the box. */
export interface Bar {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The points and the line of a scatter in the box, and the ends of its axes. */
export interface Cloud {
  readonly dots: string;
  readonly line: { readonly x1: number; readonly y1: number; readonly x2: number; readonly y2: number } | undefined;
  readonly x: readonly [number, number];
  readonly y: readonly [number, number];
}

/** The side of the box. */
const SIDE = 100;

/** Reading and laying out. */
export class Statistical {
  /** The answer of the core. */
  public static read(json: Json): Statistics {
    const fields = json.object();
    if (fields.reason !== undefined) {
      return { kind: "reason", text: json.field("reason").text() };
    }
    if (fields.histogram !== undefined) {
      const held = json.field("histogram");
      const number = (name: string) => held.field(name).number();
      const shares = held.field("shares").list((share) => share.number());
      return { kind: "histogram", low: number("low"), high: number("high"), shares, gaps: number("gaps") };
    }
    const held = json.field("scatter");
    const numbers = (name: string) => held.field(name).list((value) => value.number());
    const line = held.field("line").optional((found) => ({
      slope: found.field("slope").number(),
      intercept: found.field("intercept").number(),
      correlation: found.field("correlation").optional((value) => value.number()),
    }));
    return { kind: "scatter", x: numbers("x"), y: numbers("y"), points: held.field("points").number(), line };
  }

  /** The bars of `histogram`, the greatest share as high as the box. */
  public static bars(histogram: Histogram): Bar[] {
    const greatest = Math.max(...histogram.shares);
    const width = SIDE / histogram.shares.length;
    return histogram.shares.map((share, place) => {
      const height = (share / greatest) * SIDE;
      return { x: place * width, y: SIDE - height, width, height };
    });
  }

  /** The greatest share of `histogram`, as a percentage. */
  public static greatest(histogram: Histogram): string {
    return `${(Math.max(...histogram.shares) * 100).toPrecision(3)} %`;
  }

  /** The points of `scatter` and its line, with a margin around them. */
  public static cloud(scatter: Scatter): Cloud {
    const across = Statistical.ends(scatter.x);
    const up = Statistical.ends(scatter.y);
    const right = (value: number) => ((value - across[0]) / (across[1] - across[0])) * SIDE;
    const down = (value: number) => SIDE - ((value - up[0]) / (up[1] - up[0])) * SIDE;
    const dots = scatter.x
      .map((value, place) => `M${String(right(value))} ${String(down(scatter.y[place] ?? 0))}h0`)
      .join("");
    const { line } = scatter;
    const at = (value: number) => (line === undefined ? 0 : down(line.intercept + line.slope * value));
    return {
      dots,
      line: line && { x1: 0, y1: at(across[0]), x2: SIDE, y2: at(across[1]) },
      x: across,
      y: up,
    };
  }

  /** The least and greatest of `values` with a margin, and a range about a single one. */
  private static ends(values: readonly number[]): [number, number] {
    const least = values.reduce((left, value) => Math.min(left, value), Infinity);
    const greatest = values.reduce((left, value) => Math.max(left, value), -Infinity);
    const margin = greatest > least ? (greatest - least) * 0.05 : Math.max(Math.abs(least), 1) / 2;
    return [least - margin, greatest + margin];
  }
}
