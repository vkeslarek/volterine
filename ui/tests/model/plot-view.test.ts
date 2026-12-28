//! A view and the data it shows, without a page: curves that cross it between their rows, ranges without peaks, the view
//! after the data changed, the marks of cut peaks, the bar beyond the data and the least height of a frame.

import { describe, expect, it } from "vitest";

import { Peaks, type Spread, type UnitSpread } from "../../src/model/Peaks";
import { Plot, type PlotState } from "../../src/model/Plot";
import { PlotGestures } from "../../src/model/PlotGestures";
import { PlotLayout, type Frame } from "../../src/model/PlotLayout";
import { PlotLimits, type Extents } from "../../src/model/PlotLimits";
import { PlotViews } from "../../src/model/PlotViews";
import { RangeBar } from "../../src/model/RangeBar";
import { Subjects } from "../../src/model/Subjects";
import { AxisScale, type Range } from "../../src/plot/AxisScale";
import type { PanePicture } from "../../src/plot/Picture";
import { Traces, type Samples } from "../../src/plot/Trace";

/** Panes, frames and curves of one axis of amperes. */
class View {
  public static rows(x: number[], y: number[]): Samples {
    return { kind: "samples", x: new Float64Array(x), y: new Float64Array(y) };
  }

  public static pane(x: Range, y: Range, traces: readonly Samples[] = [], width = 1000): PanePicture {
    return {
      box: { left: 0, top: 0, width, height: 500 },
      x: new AxisScale(x),
      ticks: [],
      labelled: true,
      left: { scale: new AxisScale(y), ticks: [], title: "A" },
      right: undefined,
      curves: traces.map((trace) => ({ trace, side: "left", colour: "red" })),
    };
  }

  public static frame(columns: readonly number[] = [0]): Frame {
    return {
      kind: "curves",
      box: { left: 0, top: 0, width: 1000, height: 500 },
      units: { left: "A", right: undefined },
      drawn: columns.map((column) => ({
        curve: { subject: { kind: "probe", id: "p" }, called: "i", colour: 0 },
        name: "i",
        signal: {
          name: "i",
          unit: "A",
          kind: "current",
          terminals: [],
          probe: "p",
          column,
          phase: undefined,
          unwrapped: undefined,
        },
        column,
        side: "left",
        unit: "A",
      })),
    };
  }

  public static units(least: number, greatest: number, lower: number, upper: number): Record<string, UnitSpread> {
    const spreads = new Map<number, Spread>([[0, { least, greatest, lower, upper }]]);
    return Peaks.units([View.frame()], spreads);
  }

  public static data(units: Record<string, UnitSpread>, to = 1e-3): Extents {
    return Peaks.extents([0, to], false, units, []);
  }
}

const whole = { from: 0, to: 1e-3 };

describe("a segment that crosses the view", () => {
  // Ten rows of a sweep from 0 to 9, from 3 V to 3.9 V.
  const places = Array.from({ length: 10 }, (_, place) => place);
  const trace = View.rows(
    places,
    places.map((place) => 3 + place / 10),
  );

  it("is what the height is scaled to, though no row lies inside", () => {
    const [low, high] = Traces.reach(trace, new AxisScale({ from: 3.27, to: 3.88 }));
    expect(low).toBeCloseTo(3.327);
    expect(high).toBeCloseTo(3.388);
    expect(Traces.reach(View.rows([0, 1], [0, 1]), new AxisScale({ from: 0.5, to: 0.6 }))).toEqual([
      expect.closeTo(0.5),
      expect.closeTo(0.6),
    ]);
    // A falling scale as well.
    const falling = View.rows([9, 0], [9, 0]);
    expect(Traces.reach(falling, new AxisScale({ from: 4, to: 5 }))).toEqual([expect.closeTo(4), expect.closeTo(5)]);
  });

  it("is marked where it passes above the frame", () => {
    const pane = View.pane({ from: 3.2, to: 3.8 }, { from: -0.5, to: 0.5 }, [View.rows([0, 9], [1, 1])]);
    const marks = Peaks.marks(pane, { name: "v", unit: "V" });
    expect(marks.map((mark) => mark.up)).toEqual([true]);
  });
});

describe("the marks of cut peaks", () => {
  /** `count` spikes of 2 A, one every `every` pixels of 1000, over 36 mA. */
  const spikes = (count: number, every: number) => {
    const x: number[] = [];
    const y: number[] = [];
    for (let spike = 0; spike < count; spike += 1) {
      const at = (spike * every + 1) / 1000;
      x.push(at, at + 0.0002, at + 0.0004);
      y.push(0.036, 2, 0.036);
    }
    const pane = View.pane({ from: 0, to: 1 }, { from: -0.01, to: 0.05 }, [View.rows(x, y)]);
    return Peaks.marks(pane, { name: "time", unit: "s" });
  };

  it("is one for each while there is room", () => {
    expect(spikes(20, 40)).toHaveLength(20);
  });

  it("says how many where they are closer than the arrows, along the whole stretch", () => {
    const marks = spikes(200, 4);
    expect(marks.length).toBeGreaterThan(50);
    const places = marks.map((mark) => mark.x);
    expect(Math.max(...places)).toBeGreaterThan(780);
    places.slice(1).forEach((place, before) => {
      expect(place - (places[before] ?? 0)).toBeGreaterThanOrEqual(9);
    });
    expect(marks.reduce((sum, mark) => sum + mark.count, 0)).toBe(200);
    expect(marks[0]?.words).toMatch(/^\d+ peaks, up to 2 A at /);
  });

  it("writes a time no finer than it is known", () => {
    const count = 1000;
    const least = new Float64Array(count);
    const greatest = new Float64Array(count).fill(0.036);
    greatest[0] = 2.3;
    greatest[99] = 2.3;
    const span = { from: 0, to: 1.3e-3, logarithmic: false };
    const pane = {
      ...View.pane({ from: 0, to: 1.3e-3 }, { from: -0.01, to: 0.05 }),
      curves: [{ trace: { kind: "columns" as const, span, least, greatest }, side: "left" as const, colour: "red" }],
    };
    expect(Peaks.marks(pane, { name: "time", unit: "s" }).map((mark) => mark.words)).toEqual([
      "2.3 A at about 1 µs",
      "2.3 A at about 129 µs",
    ]);
  });
});

describe("the range without peaks", () => {
  it("is a range a person reads around a constant, and holds the rest", () => {
    // Pulses of 5 V over 0: the bounds of the rest are both 0.
    const offers = Peaks.offers(View.units(0, 5, 0, 0), []);
    expect(offers["A"]).toEqual({ from: -0.005, to: 0.005 });
    const rest = Peaks.offers(View.units(0, 2.3, 0.036, 0.036), [])["A"];
    expect(rest?.from).toBeCloseTo(0.0324);
    expect(rest?.to).toBeCloseTo(0.0396);
    // A width that is nothing beside the peaks is a constant too.
    expect(Peaks.offers(View.units(-1e-9, 5, -3e-9, 2e-9), [])["A"]?.to).toBeGreaterThan(1e-3);
  });

  it("is offered only when it gains twice and leaves curves in view", () => {
    const units = View.units(0, 2.3, 0, 0.036);
    const everything = AxisScale.around(0, 2.3);
    const curve = View.rows([0, 5e-4, 1e-3], [0, 2.3, 0]);
    expect(Peaks.hiding(Plot.of([]), [View.pane(whole, everything, [curve])], units)).toHaveLength(1);
    // In this view the curve is nowhere within the rest.
    const peak = View.rows([0, 5e-4, 1e-3], [2, 2.3, 2]);
    expect(Peaks.hiding(Plot.of([]), [View.pane(whole, everything, [peak])], units)).toEqual([]);
    expect(Peaks.offers(View.units(0, 0.06, 0, 0.036), [])).toEqual({});
  });

  it("tells both sides when both are cut", () => {
    const units = View.units(-2.05, 2.05, -0.3, 1.5);
    const offers = Peaks.offers(View.units(-2.05, 2.05, 0, 0.036), []);
    expect(offers["A"]).toBeDefined();
    const pane = View.pane(whole, AxisScale.around(-2.05, 2.05));
    expect(Peaks.hiding(Plot.of([]), [pane], View.units(-2.05, 2.05, 0, 0.036))[0]?.peaks).toBe(
      "from -2.05 A to 2.05 A",
    );
    expect(units["A"]).toBeDefined();
  });
});

describe("a view over new data", () => {
  const units = View.units(0, 2.3, 0, 0.036);
  const data = View.data(units);
  const offers = Peaks.offers(units, []);
  const spans = (run: string, columns = [0]) => PlotViews.spans(run, [View.frame(columns)]);
  const cutting = (plot: PlotState, seen: Record<string, UnitSpread>) => {
    const pane = View.pane(whole, AxisScale.around(0, 2.3));
    return Peaks.toggled(plot, Peaks.hiding(plot, [pane], seen), false);
  };

  it("keeps a range a person typed while the data is the same", () => {
    const typed = { ...Plot.of([]), x: { from: -1, to: 1 }, y: { A: { from: -9, to: 9 } } };
    const first = PlotViews.settled(typed, data, spans("1"), offers);
    expect(first.x).toEqual(typed.x);
    expect(PlotViews.settled(first, data, spans("1"), offers)).toBe(first);
  });

  it("is brought inside the limits of a shorter run", () => {
    const seen = PlotViews.settled({ ...Plot.of([]), x: { from: 4e-4, to: 6e-4 } }, data, spans("1"), offers);
    const shorter = View.data(units, 1e-4);
    const then = PlotViews.settled(seen, shorter, spans("2"), offers);
    expect(then.x).toBeUndefined();
    const near = PlotViews.settled({ ...seen, x: { from: 9e-5, to: 11e-5 } }, shorter, spans("2"), offers);
    expect(near.x?.to).toBeCloseTo(shorter.x?.to ?? 0, 9);
    expect((near.x?.to ?? 0) - (near.x?.from ?? 0)).toBeCloseTo(2e-5, 9);
  });

  it("works a cut out again for the new run, or lifts it and gives the range back", () => {
    const typed = { from: -1, to: 3 };
    let plot = PlotViews.settled({ ...Plot.of([]), y: { A: typed } }, data, spans("1"), offers);
    plot = cutting(plot, units);
    expect(PlotViews.effective(plot, offers).y["A"]).toEqual(offers["A"]);
    const higher = Peaks.offers(View.units(0, 3, 0.5, 0.536), []);
    expect(PlotViews.effective(plot, higher).y["A"]).toEqual(higher["A"]);
    const again = PlotViews.settled(plot, data, spans("2"), higher);
    expect(again.y["A"]).toEqual(higher["A"]);
    const lifted = PlotViews.settled(plot, data, spans("2"), {});
    expect(lifted.cut).toEqual({});
    expect(lifted.y["A"]).toEqual(typed);
    // While a run grows nothing is offered: everything shows.
    expect(PlotViews.effective(plot, {}).y["A"]).toEqual(typed);
  });

  it("gives back the same view after cutting and restoring", () => {
    const plot = { ...Plot.of([]), y: { A: { from: -1, to: 3 } } };
    const cut = cutting(plot, units);
    const back = Peaks.toggled(cut, Peaks.hiding(cut, [View.pane(whole, AxisScale.around(0, 0.036))], units), true);
    expect(back).toEqual(plot);
  });

  it("has a way back when nothing of it shows", () => {
    const curve = View.rows([0, 1e-3], [0, 0.036]);
    const away = View.pane({ from: 1, to: 2 }, { from: 0, to: 1 }, [curve]);
    const below = View.pane(whole, { from: 1, to: 2 }, [curve]);
    const seen = View.pane(whole, { from: 0, to: 1 }, [curve]);
    const typed = { ...Plot.of([]), x: { from: 1, to: 2 } };
    expect(PlotViews.emptied(typed, [away, seen, below])).toEqual([0, 2]);
    // Nothing to go back to: no way is offered.
    expect(PlotViews.emptied(Plot.of([]), [below])).toEqual([]);
  });

  it("has limits for one row, and for a curve without a number", () => {
    const one = Peaks.extents([0, 0], false, units, []);
    expect(one.x).toEqual({ from: -1, to: 1 });
    const none = Peaks.widened({}, [View.frame()], new Map());
    expect(Peaks.extents([0, 1], false, none, []).y["A"]).toEqual({ from: -1, to: 1 });
    // While a run grows the limits are those of what came so far.
    const grown = Peaks.widened({}, [View.frame()], new Map([[0, View.rows([0, 1], [-5, 5])]]));
    expect(Peaks.extents([0, 1], false, grown, []).y["A"]).toEqual({ from: -5.8, to: 5.8 });
  });
});

describe("the bar and the drags", () => {
  const data = View.data(View.units(0, 1, 0, 1));

  it("tells that the view goes beyond the data", () => {
    expect(RangeBar.beyond(new AxisScale({ from: -1.49, to: 0.99 }), data.x)).toEqual({ left: true, right: true });
    expect(RangeBar.beyond(new AxisScale({ from: 0, to: 5e-4 }), data.x)).toEqual({ left: false, right: false });
  });

  it("stops an end of the window before it collapses", () => {
    const view = new AxisScale({ from: 2e-4, to: 4e-4 });
    for (const [grip, by] of [
      ["from", 0.9],
      ["to", -0.9],
    ] as const) {
      const next = RangeBar.dragged(grip, view, whole, by);
      expect(next.to - next.from).toBeGreaterThan(0.011e-3);
    }
  });

  it("holds the far end of a long drag along an axis, and never jumps back", () => {
    const pane = { ...View.pane(whole, { from: 0, to: 1 }), box: { left: 0, top: 0, width: 800, height: 30 } };
    const gesture = { kind: "stretch", pane: 0, zone: "left", from: [-20, 20], view: pane } as const;
    let narrowest = 1;
    for (const up of [100, 300, 500, 900]) {
      const { y } = PlotGestures.stretched(Plot.of([]), gesture, [-20, 20 - up], data);
      const range = y["A"] ?? { from: 0, to: 1 };
      expect(range.to - range.from).toBeLessThanOrEqual(narrowest);
      narrowest = range.to - range.from;
    }
    expect(narrowest).toBeLessThan(1e-6);
  });

  it("keeps each frame 60 pixels high", () => {
    for (const bode of [false, true]) {
      const height = PlotLayout.needed(bode ? 2 : 1);
      const signal = View.frame().drawn[0]?.signal;
      const summary = {
        analysis: "ac" as const,
        run: "1",
        state: "done" as const,
        rows: 2,
        reach: [1, 2] as const,
        scale: { name: "f", unit: "Hz", logarithmic: true },
        signals: signal === undefined ? [] : [{ ...signal, phase: bode ? 1 : undefined }],
        readings: [],
        notes: [],
        elapsed: 1,
        stale: false,
        gone: undefined,
      };
      const frames = PlotLayout.frames({ curves: [], wrapped: false }, summary, 800, height, new Subjects(undefined));
      for (const frame of frames) {
        expect(frame.box.height).toBeGreaterThanOrEqual(60);
      }
      expect(frames).toHaveLength(bode ? 2 : 1);
    }
    expect(PlotLimits.NONE.x).toBeUndefined();
  });
});

/** Numbers that are the same at every run and look like noise. */
class Noise {
  private seed: number;

  public constructor(seed: number) {
    this.seed = seed;
  }

  public next(): number {
    this.seed = (this.seed * 48271) % 2147483647;
    return this.seed / 2147483647;
  }
}

describe("any spread a curve may have", () => {
  it("is offered inside the data, holds the rest, shows the curve and comes back the same", () => {
    const noise = new Noise(7);
    let offered = 0;
    for (let trial = 0; trial < 3000; trial += 1) {
      const size = 10 ** Math.floor(noise.next() * 14 - 9);
      const rest = noise.next() < 0.4 ? 0 : (noise.next() - 0.5) * size;
      const body = noise.next() < 0.4 ? 0 : noise.next() * size * 0.1;
      const peak = rest + body + noise.next() * size * 30 * (noise.next() < 0.3 ? 0 : 1);
      const dip = rest - (noise.next() < 0.3 ? noise.next() * size * 30 : 0);
      const units = View.units(dip, peak, rest, rest + body);
      const offers = Peaks.offers(units, []);
      const offer = offers["A"];
      const everything = AxisScale.around(dip, peak);
      const curve = View.rows([0, 4e-4, 5e-4, 6e-4, 1e-3], [rest, rest + body, peak, dip, rest]);
      const pane = View.pane(whole, everything, [curve]);
      const hiding = Peaks.hiding(Plot.of([]), [pane], units);
      const told = `trial ${String(trial)}: ${String([dip, rest, body, peak])}`;
      if (offer === undefined) {
        expect(hiding, told).toEqual([]);
        continue;
      }
      offered += 1;
      expect(offer.from, told).toBeGreaterThanOrEqual(everything.from);
      expect(offer.to, told).toBeLessThanOrEqual(everything.to);
      expect(offer.from, told).toBeLessThanOrEqual(rest);
      expect(offer.to, told).toBeGreaterThanOrEqual(rest + body);
      expect((everything.to - everything.from) / (offer.to - offer.from), told).toBeGreaterThan(2);
      expect(Traces.seen(curve, new AxisScale(whole), offer), told).toBe(true);
      const cut = Peaks.toggled(Plot.of([]), hiding, false);
      const there = Peaks.hiding(cut, [View.pane(whole, offer, [curve])], units);
      expect(Peaks.toggled(cut, there, true), told).toEqual(Plot.of([]));
    }
    expect(offered).toBeGreaterThan(500);
  });
});
