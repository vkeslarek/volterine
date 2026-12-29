/** What a plot asks for while its view is moved along, zoomed and resized. */

import { describe, expect, it } from "vitest";

import { WindowSpan } from "../../src/model/WindowSpan";
import { AxisScale } from "../../src/plot/AxisScale";

describe("the window a plot asks for", () => {
  it("is asked once for a move within a view's width, and anew for another width or detail", () => {
    for (const logarithmic of [false, true]) {
      let view = new AxisScale({ from: 10, to: 20 }, logarithmic);
      let held = WindowSpan.next(undefined, view, 100);
      expect([held.from, held.to, held.pixels]).toEqual([10, 20, 100]);
      const asked = new Set([held]);
      for (let move = 0; move < 10; move += 1) {
        view = view.panned(0.09);
        held = WindowSpan.next(held, view, 100);
        asked.add(held);
      }
      // The view alone, then one with a width on each side for all ten moves.
      expect(asked.size).toBe(2);
      expect(held.pixels).toBe(300);
      expect(WindowSpan.next(held, view.panned(0.5), 100).pixels).toBe(300);
      expect(WindowSpan.next(held, view.panned(5), 100).pixels).toBe(100);
      expect(WindowSpan.next(held, view.zoomedAt(0.5, 2), 100).pixels).toBe(100);
      expect(WindowSpan.next(held, view, 120).pixels).toBe(120);
    }
  });
});
