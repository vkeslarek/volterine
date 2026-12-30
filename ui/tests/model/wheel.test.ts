/** How much the wheel zooms in the web views there are. */

import { describe, expect, it } from "vitest";

import { NOTCH_FACTOR, Wheel } from "../../src/model/WheelTurn";

describe("a turn of the wheel", () => {
  it("magnifies a notch alike everywhere, and a small turn by its share", () => {
    const webkit = Wheel.notch("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15 (KHTML, like Gecko)", 720);
    const chromium = Wheel.notch("AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36", 720);
    expect(webkit).toBeCloseTo(80.3, 0);
    const factor = (delta: number, mode: number, notch: number, pinch = false) =>
      Math.exp(Wheel.zoom({ delta, mode, pinch }, notch));
    for (const [delta, mode, notch] of [
      [-webkit, 0, webkit],
      [-120, 0, chromium],
      [-3, 1, chromium],
    ] as const) {
      expect(factor(delta, mode, notch)).toBeCloseTo(NOTCH_FACTOR, 6);
      expect(factor(-delta, mode, notch)).toBeCloseTo(1 / NOTCH_FACTOR, 6);
    }
    // Ten events of a touchpad that add up to a notch are a notch.
    expect(factor(-webkit / 10, 0, webkit) ** 10).toBeCloseTo(NOTCH_FACTOR, 6);
    expect(factor(-5, 0, chromium, true)).toBeCloseTo(Math.exp(0.05), 6);
    // Notches that waited for a late window come as one event: none is lost, and no event leaps farther than four.
    expect(factor(-3 * webkit, 0, webkit)).toBeCloseTo(NOTCH_FACTOR ** 3, 6);
    expect(factor(-120, 0, chromium, true)).toBeCloseTo(NOTCH_FACTOR, 6);
    expect(factor(-5000, 0, chromium)).toBeCloseTo(NOTCH_FACTOR ** 4, 6);
  });
});
