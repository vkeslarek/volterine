/** How much the wheel zooms in the web views there are. */

import { describe, expect, it } from "vitest";

import {
  NOTCH_FACTOR,
  PLOT_NOTCH_FACTOR,
  PLOT_SWIPE_DOUBLES,
  PlotWheel,
  StepWheel,
  Wheel,
} from "../../src/model/WheelTurn";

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

/**
 * Streams as a mouse, a fine wheel and a touchpad send them, written by hand: none of a person's window is kept. Each
 * turn is its pixels and the milliseconds after the one before.
 */
class Stream {
  public static readonly WEBKIT = Wheel.notch("AppleWebKit/605.1.15", 720);
  public static readonly CHROMIUM = Wheel.notch("AppleWebKit/537.36 Chrome/140.0", 720);

  public static timed(turns: readonly (readonly [number, number])[]) {
    let time = 0;
    return turns.map(([delta, after]) => {
      time += after;
      return { delta, mode: 0, pinch: false, time };
    });
  }

  /** Fingers drawn across a pad: sizes that vary, every 16 ms. */
  public static slow(): [number, number][] {
    return Array.from({ length: 60 }, (_, place) => [[12, 17, 21, 16][place % 4] ?? 0, 16]);
  }

  /** A flick: large turns, then its inertia, which dies away. */
  public static flick(): [number, number][] {
    const hand: [number, number][] = [8, 40, 96, 150, 190, 230].map((delta) => [delta, 16]);
    return [...hand, ...Array.from({ length: 80 }, (_, place): [number, number] => [220 * 0.95 ** place, 16])];
  }

  /** What the turns zoom a plot by, together. */
  public static zoomed(turns: readonly (readonly [number, number])[], notch: number): number {
    const plot = new PlotWheel();
    return Math.exp(Stream.timed(turns).reduce((sum, turn) => sum + plot.zoom(turn, notch), 0));
  }

  /** The steps the turns take. */
  public static steps(turns: readonly (readonly [number, number])[], notch: number): number {
    const knob = new StepWheel();
    return Stream.timed(turns).reduce((sum: number, turn) => sum + knob.step(turn, notch), 0);
  }
}

describe("the wheel over a plot and a scope", () => {
  it("takes a notch of a mouse as one notch and one step, however fast the next follows", () => {
    for (const notch of [Stream.WEBKIT, Stream.CHROMIUM]) {
      expect(1 / Stream.zoomed([[notch, 16]], notch)).toBeCloseTo(PLOT_NOTCH_FACTOR, 6);
      const five = Array.from({ length: 5 }, (): [number, number] => [-notch, 16]);
      expect(Stream.zoomed(five, notch)).toBeCloseTo(PLOT_NOTCH_FACTOR ** 5, 6);
      expect(Stream.steps(five, notch)).toBe(-5);
      // Two that waited for a late window come as one: one step.
      expect(Stream.steps([[2 * notch, 16]], notch)).toBe(1);
    }
  });

  it("takes a swipe by its pixels, and its inertia neither multiplies nor runs through the scale", () => {
    for (const notch of [Stream.WEBKIT, Stream.CHROMIUM]) {
      // About a thousand pixels, from edge to edge: twice.
      expect(1 / Stream.zoomed(Stream.slow(), notch)).toBeGreaterThan(1.8);
      expect(1 / Stream.zoomed(Stream.slow(), notch)).toBeLessThan(2.2);
      expect(1 / Stream.zoomed(Stream.flick(), notch)).toBeLessThanOrEqual(4.6);
      for (const swipe of [Stream.slow(), Stream.flick()]) {
        expect(Stream.steps(swipe, notch)).toBeGreaterThanOrEqual(1);
        expect(Stream.steps(swipe, notch)).toBeLessThanOrEqual(5);
      }
      // The other way starts again, at once.
      expect(Stream.steps([...Stream.flick(), [-notch, 16]], notch)).toBe(Stream.steps(Stream.flick(), notch) - 1);
    }
  });

  it("gathers a fine wheel to a step a notch, rounding no turn up", () => {
    const fine = Array.from({ length: 16 }, (): [number, number] => [Stream.CHROMIUM / 8, 100]);
    expect(Stream.steps(fine, Stream.CHROMIUM)).toBe(2);
    const zoomed = 2 ** ((2 * Stream.CHROMIUM) / PLOT_SWIPE_DOUBLES);
    expect(1 / Stream.zoomed(fine, Stream.CHROMIUM)).toBeCloseTo(zoomed, 6);
  });
});
