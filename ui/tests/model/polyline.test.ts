//! The points of a curve as they are stroked: thinned to each column of pixels and clipped to the frame.

import { describe, expect, it } from "vitest";

import { Polyline, type Dot } from "../../src/plot/Polyline";

describe("the line handed to the canvas", () => {
  const box = { left: 0, top: 0, width: 100, height: 50 };

  it("has four points to a column however many rows fall on it, and stays by its frame", () => {
    // The whole run on one column of pixels, its spikes a million pixels out.
    const rows = Array.from({ length: 1000 }, (_, place): Dot => [40 + place * 1e-9, place % 100 === 0 ? -1e6 : 1e4]);
    const runs = Polyline.runs(rows, box);
    const points = runs.flat();
    expect(points.length).toBeLessThanOrEqual(8);
    expect(points.length).toBeGreaterThan(0);
    for (const [, down] of points) {
      expect(down).toBeGreaterThanOrEqual(-4);
      expect(down).toBeLessThanOrEqual(54);
    }
  });

  it("is broken by what is no number, keeps a lone row and drops what passes by", () => {
    expect(
      Polyline.runs(
        [
          [10, 10],
          [20, 20],
          [30, Number.NaN],
          [40, 30],
        ],
        box,
      ),
    ).toEqual([
      [
        [10, 10],
        [20, 20],
      ],
      [[40, 30]],
    ]);
    expect(
      Polyline.runs(
        [
          [10, 500],
          [90, 600],
        ],
        box,
      ),
    ).toEqual([]);
  });
});
