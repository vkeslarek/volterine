//! How a plot is scaled, without a page: the reach of zoom and pan, the peaks that hide the rest of a curve, the
//! gestures on an axis and the bar of the whole run.

import { describe, expect, it } from "vitest";

import { Peaks, type Spread } from "../../src/model/Peaks";
import { Plot, type PlotState } from "../../src/model/Plot";
import { PlotGestures, type PlotGesture } from "../../src/model/PlotGestures";
import { PlotLayout, type Frame } from "../../src/model/PlotLayout";
import type { ResultSummary } from "../../src/model/ResultAnswers";
import { PlotLimits, type Extents } from "../../src/model/PlotLimits";
import { RangeBar } from "../../src/model/RangeBar";
import { AxisScale, type Range } from "../../src/plot/AxisScale";
import type { PanePicture } from "../../src/plot/Picture";
import type { Columns, Samples } from "../../src/plot/Trace";

/** A run of 1 ms: a square wave of 36 mA with spikes of 2.3 A. */
class Run {
  public static readonly DATA: Extents = {
    x: PlotLimits.beside(0, 1e-3, false),
    y: { A: { from: -0.2, to: 2.5 } },
    body: { A: 0.018 },
  };

  /** A pane of 1000 by 500 pixels at the origin that shows `x` and the current `y`. */
  public static pane(x: Range, y: Range, curves: PanePicture["curves"] = []): PanePicture {
    return {
      box: { left: 0, top: 0, width: 1000, height: 500 },
      x: new AxisScale(x),
      ticks: [],
      labelled: true,
      left: { scale: new AxisScale(y), ticks: [], unit: "A", title: "A" },
      right: undefined,
      curves,
    };
  }

  /** Column 0 drawn on the left in `unit`. */
  public static drawn(unit: string): Frame["drawn"][number] {
    const signal = { name: "i", unit, kind: "current", terminals: [], probe: "p", column: 0 } as const;
    return {
      curve: { subject: { kind: "probe", id: "p" }, called: "i", colour: 0 },
      name: "i",
      signal: { ...signal, phase: undefined, unwrapped: undefined },
      column: 0,
      side: "left",
      unit,
      shownAs: "curves",
    };
  }

  public static width({ from, to }: Range): number {
    return to - from;
  }
}

const whole = { from: 0, to: 1e-3 };
const beside = PlotLimits.beside(0, 1e-3, false);
const all = { from: -0.2, to: 2.5 };

describe("the reach of the pointer", () => {
  const view = Run.pane(whole, all);
  const turn = (plot: PlotState, pane: PanePicture, at: [number, number], factor: number) =>
    PlotGestures.wheeled(plot, [pane], at, { factor, vertical: false }, Run.DATA);

  it("zooms out no farther than the data and a little room, along the scale and the values", () => {
    expect(turn(Plot.of([]), view, [500, 200], 1e-9).x).toEqual(beside);
    expect(turn(Plot.of([]), view, [-20, 200], 1e-9).y["A"]).toEqual(Run.DATA.y["A"]);
    // Turned again at the data, nothing moves.
    expect(turn(Plot.of([]), Run.pane(beside, all), [900, 200], 0.5).x).toEqual(beside);
  });

  it("leaves a range typed beyond the data, and widens it no more", () => {
    const typed = { from: -5, to: 5 };
    const out = turn(Plot.of([]), Run.pane(typed, all), [500, 200], 0.5);
    expect(out.x).toEqual(typed);
    const into = turn(Plot.of([]), Run.pane(typed, all), [500, 200], 2);
    expect(into.x).toEqual({ from: -2.5, to: 2.5 });
  });

  it("keeps data in sight under a pan however far it is dragged", () => {
    const pane = Run.pane(whole, all);
    const gesture: PlotGesture = { kind: "pan", pane: 0, zone: "frame", from: [500, 250], view: pane };
    for (const to of [
      [1e9, 1e9],
      [-1e9, -1e9],
    ] as const) {
      const { x, y } = PlotGestures.panned(Plot.of([]), gesture, to, Run.DATA);
      const shown = x ?? whole;
      expect(Math.min(shown.to, beside.to) - Math.max(shown.from, beside.from)).toBeGreaterThan(1.9e-4);
      const values = y["A"] ?? all;
      expect(Math.min(values.to, all.to) - Math.max(values.from, all.from)).toBeGreaterThan(0.5);
    }
  });

  it("zooms in no farther than numbers tell points apart", () => {
    let plot = Plot.of([]);
    let pane = view;
    for (let step = 0; step < 200; step += 1) {
      plot = turn(plot, pane, [500, 200], 3);
      pane = Run.pane(plot.x ?? whole, all);
    }
    const { from, to } = plot.x ?? whole;
    expect(to - from).toBeGreaterThan(9e-13);
    expect(to - from).toBeLessThan(1e-11);
    const labels = new AxisScale({ from, to }).ticks(8).map((tick) => tick.label);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it("holds a logarithmic axis the same way", () => {
    const sweep = PlotLimits.beside(10, 1e6, true);
    expect(sweep.from).toBeCloseTo(7.943, 2);
    const scale = new AxisScale({ from: 100, to: 1000 }, true);
    const out = PlotLimits.held(scale, scale.zoomedAt(0.5, 0.01), sweep, "zoom");
    expect([out.from, out.to]).toEqual([expect.closeTo(sweep.from, 6), expect.closeTo(sweep.to, 0)]);
    const away = PlotLimits.held(scale, scale.panned(50), sweep, "pan");
    expect(away.from).toBeLessThan(sweep.to);
  });
});

describe("the gestures on an axis", () => {
  it("stretch it about where it was taken, up or right to magnify", () => {
    const pane = Run.pane(whole, all);
    const taken = PlotGestures.press(
      Plot.of([]),
      [pane],
      { at: [-30, 450], button: 0, control: false, shift: false },
      "move",
    );
    expect(taken?.kind).toBe("stretch");
    if (taken?.kind !== "stretch") {
      return;
    }
    const y = PlotGestures.stretched(Plot.of([]), taken, [-30, 100], Run.DATA).y["A"] ?? all;
    expect(Run.width(y)).toBeLessThan(Run.width(all) / 3);
    // The value under the pointer stays.
    expect(new AxisScale(y).share(pane.left.scale.value(0.1))).toBeCloseTo(0.1);
    const along = PlotGestures.press(
      Plot.of([]),
      [pane],
      { at: [500, 510], button: 0, control: false, shift: false },
      "move",
    );
    if (along?.kind !== "stretch") {
      expect(along?.kind).toBe("stretch");
      return;
    }
    const x = PlotGestures.stretched(Plot.of([]), along, [800, 510], Run.DATA).x ?? whole;
    expect(Run.width(x)).toBeLessThan(6e-4);
    expect(
      PlotGestures.press(Plot.of([]), [pane], { at: [-30, 450], button: 1, control: false, shift: false }, "move")
        ?.kind,
    ).toBe("pan");
  });

  it("shape the pointer", () => {
    expect(PlotGestures.pointerShape(undefined, { pane: 0, zone: "left" }, "move")).toBe("cursor-y");
    expect(PlotGestures.pointerShape(undefined, { pane: 0, zone: "x" }, "zoom")).toBe("cursor-x");
    const inside = { pane: 0, zone: "frame" } as const;
    expect([
      PlotGestures.pointerShape(undefined, inside, "move"),
      PlotGestures.pointerShape(undefined, inside, "a"),
    ]).toEqual(["cursor-move", ""]);
  });

  it("step about the curves, and fit one axis alone", () => {
    const pane = Run.pane(whole, all);
    let plot = Plot.of([]);
    plot = PlotGestures.stepped(plot, pane, "left", 10, Run.DATA);
    const y = plot.y["A"] ?? all;
    expect(Run.width(y)).toBeCloseTo(0.27);
    expect(y.from).toBeLessThan(0);
    expect(y.to).toBeGreaterThan(0.036);
    plot = PlotGestures.stepped(plot, pane, "x", 2, Run.DATA);
    expect(plot.x).toEqual({ from: 2.5e-4, to: 7.5e-4 });
    expect(PlotGestures.fittedAxis(plot, pane, "left")).toMatchObject({ x: plot.x, y: {} });
    expect(PlotGestures.fittedAxis(plot, pane, "x").y).toEqual(plot.y);
    expect(Plot.heightFitted(plot)).toMatchObject({ x: plot.x, y: {} });
  });
});

describe("peaks that hide the rest", () => {
  const frame: Frame = {
    kind: "curves",
    box: { left: 0, top: 0, width: 1000, height: 500 },
    units: { left: "A", right: undefined },
    drawn: [Run.drawn("A")],
  };
  const spread = (least: number, greatest: number, lower: number, upper: number) =>
    new Map<number, Spread>([[0, { least, greatest, lower, upper }]]);
  const units = Peaks.units([frame], spread(0, 2.3, 0, 0.036));
  const everything = AxisScale.around(0, 2.3);

  it("are told with their numbers when the axis is more than twice what the rest needs", () => {
    const [hiding, ...others] = Peaks.hiding(Plot.of([]), [Run.pane(whole, everything)], units);
    expect(others).toEqual([]);
    expect(Peaks.said(hiding === undefined ? [] : [hiding])?.words).toBe("Peaks up to 2.3 A hide the rest.");
    // A sine spends little of its time near its ends, and no more than that: nothing is said.
    const sine = Peaks.units([frame], spread(-1, 1, -0.9999, 0.9999));
    expect(Peaks.hiding(Plot.of([]), [Run.pane(whole, AxisScale.around(-1, 1))], sine)).toEqual([]);
    // Nor of a view that already leaves them out.
    expect(Peaks.hiding(Plot.of([]), [Run.pane(whole, { from: -0.01, to: 0.05 })], units)).toEqual([]);
  });

  it("leave the axis at the rest and come back", () => {
    const pane = Run.pane(whole, everything);
    const hiding = Peaks.hiding(Plot.of([]), [pane], units);
    const cut = Peaks.toggled(Plot.of([]), hiding, false);
    const rest = AxisScale.around(0, 0.036);
    expect(cut.y["A"]).toEqual({ from: rest.from, to: rest.to });
    const then = Peaks.said(Peaks.hiding(cut, [Run.pane(whole, rest)], units));
    expect(then).toMatchObject({ words: "Peaks up to 2.3 A are cut.", cut: true });
    expect(Peaks.toggled(cut, then?.which ?? [], true).y).toEqual({});
  });

  it("go down and both ways in words", () => {
    const words = (low: number, high: number) =>
      Peaks.hiding(
        Plot.of([]),
        [Run.pane(whole, AxisScale.around(low, high))],
        Peaks.units([frame], spread(low, high, 0, 0.036)),
      )[0]?.peaks;
    expect(words(-1, 0.036)).toBe("down to -1 A");
    expect(words(-1, 2)).toBe("from -1 A to 2 A");
  });

  it("are marked at the edge where they are cut, one mark to each, with the farthest value", () => {
    const x = new Float64Array([0, 1e-4, 1.000001e-4, 1.01e-4, 5e-4, 9e-4]);
    const y = new Float64Array([0.01, 2, 2.3, 0.03, -1, 0.02]);
    const trace: Samples = { kind: "samples", x, y };
    const pane = Run.pane(whole, { from: -0.01, to: 0.05 }, [{ trace, side: "left", colour: "red" }]);
    const marks = Peaks.marks(pane, { name: "time", unit: "s" });
    expect(marks.map((mark) => [mark.up, mark.y, mark.words])).toEqual([
      [true, 0, "2.3 A at 100 µs"],
      [false, 500, "-1 A at 500 µs"],
    ]);
  });

  it("are marked from the columns of a million points too", () => {
    const count = 1000;
    const least = new Float64Array(count);
    const greatest = new Float64Array(count).fill(0.036);
    for (let place = 50; place < count; place += 100) {
      greatest[place] = 2.3;
    }
    const trace: Columns = { kind: "columns", span: { ...whole, logarithmic: false }, least, greatest };
    const pane = Run.pane(whole, { from: -0.01, to: 0.05 }, [{ trace, side: "left", colour: "red" }]);
    expect(Peaks.marks(pane, { name: "time", unit: "s" })).toHaveLength(10);
  });

  it("are one mark while a curve stays beyond the edge, however far apart its rows", () => {
    const x = new Float64Array(Array.from({ length: 11 }, (_, place) => place * 1e-4));
    const y = new Float64Array(x.length).fill(-90);
    y[7] = -80;
    const trace: Samples = { kind: "samples", x, y };
    const pane = Run.pane(whole, { from: -50, to: 0 }, [{ trace, side: "left", colour: "red" }]);
    expect(Peaks.marks(pane, { name: "time", unit: "s" }).map((mark) => mark.words)).toEqual(["-90 A at 0 s"]);
  });

  it("measure the data from the spread, with room", () => {
    const data = Peaks.extents([0, 1e-3], false, units, []);
    expect(data.x).toEqual(beside);
    expect(data.y["A"]).toEqual({ from: everything.from, to: everything.to });
    expect(data.body["A"]).toBeCloseTo(0.018);
    const bode: Frame = { ...frame, kind: "magnitude", drawn: [{ ...Run.drawn("dB"), shownAs: "magnitude" }] };
    expect(Peaks.units([bode], spread(0, 10, 0.1, 1))["dB"]).toEqual({
      full: { from: -20, to: 20 },
      body: { from: -20, to: 0 },
    });
  });
});

describe("the bar of the whole run", () => {
  it("shows the view as a window that is moved, stretched by an end and kept on the bar", () => {
    const view = new AxisScale({ from: 2e-4, to: 4e-4 });
    expect(RangeBar.window(view, whole)).toEqual([expect.closeTo(0.2), expect.closeTo(0.4)]);
    const moved = RangeBar.dragged("window", view, whole, 0.1);
    expect([moved.from, moved.to]).toEqual([expect.closeTo(3e-4), expect.closeTo(5e-4)]);
    expect(RangeBar.dragged("window", view, whole, 5).to).toBeCloseTo(1e-3);
    expect(RangeBar.dragged("from", view, whole, -5).from).toBe(0);
    const crossed = RangeBar.dragged("from", view, whole, 0.9);
    expect(crossed.to).toBeCloseTo(4e-4);
    expect(crossed.from).toBeLessThan(crossed.to);
    expect(RangeBar.centred(view, whole, 0.7).from).toBeCloseTo(6e-4);
    // A view too narrow to take is drawn wide enough.
    const [left, right] = RangeBar.window(new AxisScale({ from: 5e-4, to: 5.000001e-4 }), whole);
    expect(right - left).toBeCloseTo(0.012);
    const applied = RangeBar.applied(Plot.of([]), view, moved, "window", Run.DATA);
    expect(applied.x).toEqual({ from: moved.from, to: moved.to });
  });

  it("draws no line over a stretch without a value", () => {
    const trace: Samples = {
      kind: "samples",
      x: Float64Array.of(0, 2e-4, 5e-4, 6e-4, 1e-3),
      y: Float64Array.of(1, 1, Number.NaN, 0, 0),
    };
    const path = RangeBar.path(trace, new AxisScale(whole), { from: 0, to: 1 }, 100, 20);
    expect(path.replaceAll(/[\d.]+ [\d.]+/g, "")).toBe("MLML");
  });
});

describe("the two axes of a pane", () => {
  /** A pane of a voltage from 0 to 1 and of a signal from 0 to `top`, and the plot it is of. */
  const pane = (top: number, plot = Plot.of([])) => {
    const drawn = [
      { ...Run.drawn("V"), column: 0 },
      { ...Run.drawn(""), column: 1, side: "right" as const },
    ];
    const frame: Frame = {
      kind: "curves",
      box: { left: 0, top: 0, width: 1000, height: 500 },
      drawn,
      units: { left: "V", right: "" },
    };
    const samples = (high: number): Samples => {
      return { kind: "samples", x: Float64Array.of(0, 1e-3), y: Float64Array.of(0, high) };
    };
    const summary: ResultSummary = {
      analysis: "transient",
      signals: [],
      scale: { name: "time", unit: "s", logarithmic: false },
      run: "1",
      state: "done",
      rows: 2,
      reach: [0, 1e-3],
      readings: [],
      notes: [],
      elapsed: 1,
      stale: false,
      gone: undefined,
      table: undefined,
      references: [],
      superseded: false,
    };
    const traces = new Map([
      [0, samples(1)],
      [1, samples(top)],
    ]);
    const [found] = PlotLayout.panes(plot, summary, [frame], traces, ["red"]);
    if (found === undefined) {
      throw new Error("a pane");
    }
    return found;
  };

  it("are one where they cover one stretch, named each, and stay one as they are turned", () => {
    const one = pane(1.02);
    expect(one.right?.ticks).toEqual(one.left.ticks);
    expect(one.right?.scale.share(1)).toBe(one.left.scale.share(1));
    expect([one.left.title, one.right?.title]).toEqual(["V", "signal"]);
    // Turned out to the data, which each unit has its own of, both still end at one range.
    const data = { x: undefined, y: { V: { from: -0.1, to: 1.1 }, "": { from: -0.1, to: 1.12 } }, body: {} };
    const zoomed = PlotGestures.wheeled(Plot.of([]), [one], [500, 250], { factor: 0.5, vertical: false }, data);
    expect(zoomed.y[""]).toEqual(zoomed.y["V"]);
    const far = pane(300);
    expect([far.left.scale.to < 2, (far.right?.scale.to ?? 0) > 300]).toEqual([true, true]);
  });
});

describe("the ticks of the horizontal axis", () => {
  it("are quantities with their unit, told apart however close", () => {
    const words = (from: number, to: number, unit: string, logarithmic = false) =>
      new AxisScale({ from, to }, logarithmic).ticks(logarithmic ? 8 : 5, unit).map((tick) => tick.label);
    expect(words(0, 1e-3, "s")).toEqual(["0 s", "200 µs", "400 µs", "600 µs", "800 µs", "1 ms"]);
    expect(words(10, 1e7, "Hz", true)).toEqual(["10 Hz", "100 Hz", "1 kHz", "10 kHz", "100 kHz", "1 MHz", "10 MHz"]);
    expect(words(0, 5, "V")).toEqual(["0 V", "1 V", "2 V", "3 V", "4 V", "5 V"]);
    const near = words(1, 1.000001, "s");
    expect(new Set(near).size).toBe(near.length);
  });
});
