//! When a painted sheet stands for a view that has moved on, and where it is shown then.

import { describe, expect, it } from "vitest";

import { SheetLayer } from "../../src/model/SheetLayer";
import { Viewport } from "../../src/model/Viewport";

describe("the painted layer of the sheet", () => {
  it("stands while it covers the sheet at less than twice its scale, shown where the view has it", () => {
    const painted = new Viewport(1, 100, 50);
    const area = [800, 400] as const;
    const serves = (live: Viewport) => SheetLayer.serves(painted, live, area);
    // A quarter is painted past each edge: a pan within it, not past it.
    expect([serves(new Viewport(1, 300, 50)), serves(new Viewport(1, 301, 50))]).toEqual([true, false]);
    // About the middle of the sheet it may be zoomed out to two thirds, and in up to twice.
    const about = (factor: number) => painted.zoomedAt([400, 200], factor);
    expect([0.6, 0.7, 1.9, 2].map((factor) => serves(about(factor)))).toEqual([false, true, true, false]);
    expect(SheetLayer.transform(painted, about(1.5))).toBe("translate(-200px, -100px) scale(1.5)");
  });
});
