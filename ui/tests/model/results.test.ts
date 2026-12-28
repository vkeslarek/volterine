//! The plot without a page: ticks, zoom and pan, a peak in the raster, the cursors' readouts and curves over renames.

import { describe, expect, it } from "vitest";

import { AxisForm } from "../../src/model/AxisForm";
import { Curves } from "../../src/model/Curve";
import { Plot } from "../../src/model/Plot";
import { Legend } from "../../src/model/Legend";
import { PlotGestures } from "../../src/model/PlotGestures";
import { PlotLayout } from "../../src/model/PlotLayout";
import { ReadingsOrder } from "../../src/model/ReadingsOrder";
import { CursorFacts } from "../../src/model/Readings";
import type { ResultSummary, Signal } from "../../src/model/ResultAnswers";
import { Table, type TableColumn } from "../../src/model/Table";
import { AxisScale } from "../../src/plot/AxisScale";
import { Raster } from "../../src/plot/Raster";
import { Traces, type Columns } from "../../src/plot/Trace";

/** Results for the tests. */
class Results {
  /** A signal recorded as column `column`. */
  public static signal(name: string, kind: Signal["kind"], terminals: string[], column: number): Signal {
    const unit = kind === "current" ? "A" : "V";
    return { name, unit, kind, terminals, column, phase: undefined, unwrapped: undefined };
  }

  /** A transient result of `signals`, from 0 to 1 s. */
  public static of(signals: Signal[]): ResultSummary {
    return {
      analysis: "transient",
      run: "1",
      state: "done",
      rows: 100,
      reach: [0, 1],
      scale: { name: "time", unit: "s", logarithmic: false },
      signals,
      readings: [],
      notes: [],
      elapsed: 1,
      stale: false,
      gone: undefined,
    };
  }
}

describe("an axis", () => {
  it("puts ticks a round step apart, in the prefix of its size", () => {
    const ticks = new AxisScale({ from: 0, to: 0.002 }).ticks(4);
    expect(ticks.map((tick) => tick.label)).toEqual(["0", "0.5m", "1.0m", "1.5m", "2.0m"]);
    expect(ticks.map((tick) => tick.share)).toEqual([0, 0.25, 0.5, 0.75, 1]);
  });

  it("tells apart ticks of a narrow range far from zero", () => {
    const labels = new AxisScale({ from: 4.999, to: 5.001 }).ticks(4).map((tick) => tick.label);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it("puts a decade a tick on a logarithmic scale", () => {
    const ticks = new AxisScale({ from: 1, to: 1e6 }, true).ticks(6);
    expect(ticks.map((tick) => tick.value)).toEqual([1, 10, 100, 1000, 10000, 100000, 1000000]);
    expect(ticks[3]?.share).toBeCloseTo(0.5);
  });

  it("zooms about the pointer and pans without stretching", () => {
    const axis = new AxisScale({ from: 0, to: 10 });
    const near = axis.zoomedAt(0.2, 2);
    expect(near.value(0.2)).toBeCloseTo(axis.value(0.2));
    expect(near.to - near.from).toBeCloseTo(5);
    expect([axis.panned(0.5).from, axis.panned(0.5).to]).toEqual([5, 15]);
    const decades = new AxisScale({ from: 1, to: 100 }, true).panned(0.5);
    expect([decades.from, decades.to]).toEqual([10, 1000]);
  });

  it("refuses a logarithm of zero or less with the reason", () => {
    expect(AxisForm.read("0", "10", true)).toContain("no logarithm");
    expect(AxisForm.read("-1", "1", true)).toContain("no logarithm");
    expect(AxisForm.read("1m", "10k", true)).toEqual({ from: 0.001, to: 10000, logarithmic: true });
    expect(AxisForm.read("2", "1", false)).toContain("below");
    expect(new AxisScale({ from: -1, to: 1 }, true).logarithmic).toBe(false);
  });

  it("scales a constant curve around its value, and zero from -1 to 1", () => {
    const range = (low: number, high: number) => {
      const scale = AxisScale.around(low, high);
      return [scale.from, scale.to];
    };
    expect(range(0, 0)).toEqual([-1, 1]);
    expect(range(5, 5)).toEqual([4.5, 5.5]);
    expect(range(-2, -2)).toEqual([-2.2, -1.8]);
    expect(range(0, 10)[0]).toBeLessThan(0);
  });
});

describe("the raster", () => {
  const spike = (at: number, count: number): Columns => {
    const least = new Float64Array(count);
    const greatest = new Float64Array(count);
    greatest[at] = 1;
    return { kind: "columns", span: { from: 0, to: 1, logarithmic: false }, least, greatest };
  };

  it("keeps a peak of one column when there are more columns than pixels", () => {
    const raster = new Raster(100, 50);
    raster.fill(spike(4321, 10_000), new AxisScale({ from: 0, to: 1 }), new AxisScale({ from: 0, to: 1 }), 7, 1);
    const tops = Array.from({ length: 100 }, (_, pixel) => (raster.pixels[pixel] === 7 ? pixel : -1));
    expect(tops.filter((pixel) => pixel >= 0)).toEqual([43]);
  });

  it("reaches only what is in view", () => {
    const trace = spike(90, 100);
    expect(Traces.reach(trace, new AxisScale({ from: 0, to: 0.5 }))).toEqual([0, 0]);
    expect(Traces.reach(trace, new AxisScale({ from: 0.5, to: 1 }))).toEqual([0, 1]);
  });
});

describe("the cursors", () => {
  const reading = { name: "vout", unit: "V", colour: 0, a: 1, b: 3, holdsA: true, holdsB: true };

  it("read the differences, the slope and the frequency", () => {
    const facts = CursorFacts.between(1e-3, 3e-3, "s", [reading]);
    expect(facts.map((fact) => [fact.name, fact.text])).toEqual([
      ["Δx", "2 ms"],
      ["Δy", "2 V"],
      ["Δy/Δx", "1 kV/s"],
      ["1/Δx", "500 Hz"],
    ]);
  });

  it("write no number where there is none", () => {
    expect(CursorFacts.between(1, 1, "s", [reading]).map((fact) => fact.text)).toContain("—");
    expect(CursorFacts.written(Number.NaN, "V")).toBe("—");
  });
});

describe("a curve", () => {
  const net = Results.signal("out", "net", ["R1.n", "C1.p"], 0);
  const current = Results.signal("iout", "current", ["R1.p"], 1);

  it("is found again after its net is renamed, by a terminal", () => {
    const curve = Curves.of(net);
    const renamed = Results.signal("vfiltered", "net", ["C1.p", "R1.n"], 3);
    expect(Curves.find(curve, [current, renamed])).toBe(renamed);
    expect(Curves.find(curve, [current])).toBeUndefined();
  });

  it("starts with the probes, else with the labelled nets", () => {
    const named = Results.signal("R1.n", "net", ["R1.n"], 2);
    expect(Curves.first([net, current]).map((curve) => curve.name)).toEqual(["iout"]);
    expect(Curves.first([named, net]).map((curve) => curve.name)).toEqual(["out"]);
  });

  it("is put in a plot once, with the least free colour, and taken out with its cursors", () => {
    let plot = Plot.added(Plot.of([]), Curves.of(net));
    plot = Plot.added(plot, Curves.of(net));
    plot = Plot.added(plot, Curves.of(current));
    expect(plot.curves.map((curve) => curve.colour)).toEqual([0, 1]);
    plot = { ...plot, a: { at: 0.5, curve: Curves.of(net) } };
    plot = Plot.toggled(plot, Curves.of(net));
    expect([plot.curves.map((curve) => curve.name), plot.a]).toEqual([["iout"], undefined]);
  });

  it("stays in the legend, said to be missing, when the result lacks it", () => {
    const [entry] = Legend.entries([{ ...Curves.of(net), colour: 2 }], [current]);
    expect([entry?.name, entry?.present, entry?.curve.colour]).toEqual(["out", false, 2]);
  });

  it("is read under the name the legend gives it", () => {
    const plot = Plot.of([{ name: "C1.p", kind: "net", terminals: ["C1.p"], colour: 0 }]);
    const [frame] = PlotLayout.frames(plot, Results.of([net]), 800, 300);
    expect(frame?.drawn.map((drawn) => drawn.curve.name)).toEqual(["out"]);
  });

  it("of another unit goes to the right axis", () => {
    const plot = Plot.of(Curves.first([current, Results.signal("vout", "voltage", ["C1.p"], 2)]));
    const [frame] = PlotLayout.frames(plot, Results.of([current, net]), 800, 300);
    expect(frame?.drawn.map((drawn) => [drawn.unit, drawn.side])).toEqual([
      ["A", "right"],
      ["V", "left"],
    ]);
  });
});

describe("a plot under the pointer", () => {
  const summary = Results.of([Results.signal("out", "net", ["R1.n"], 0)]);
  const plot = Plot.of(Curves.first(summary.signals));
  const frames = PlotLayout.frames(plot, summary, 700, 300);
  const panes = PlotLayout.panes(plot, summary, frames, new Map(), ["red"]);
  const [pane] = panes;

  it("zooms in x at the wheel, in y with Shift and over an axis", () => {
    const middle: [number, number] = [(pane?.box.left ?? 0) + (pane?.box.width ?? 0) / 2, 100];
    const wheeled = PlotGestures.wheeled(plot, panes, middle, 2, false);
    expect([wheeled.x, wheeled.y]).toEqual([{ from: 0.25, to: 0.75 }, {}]);
    expect(Object.keys(PlotGestures.wheeled(plot, panes, middle, 2, true).y)).toEqual(["V"]);
    expect(Object.keys(PlotGestures.wheeled(plot, panes, [10, 100], 2, false).y)).toEqual(["V"]);
    expect(Plot.fitted(wheeled).x).toBeUndefined();
  });

  it("zooms to a box, and a click zooms nothing", () => {
    if (pane === undefined) {
      throw new Error("no pane");
    }
    const { box } = pane;
    const at = (x: number, y: number): [number, number] => [box.left + x * box.width, box.top + y * box.height];
    expect(PlotGestures.boxed(plot, pane, at(0.25, 0.5), at(0.75, 0.5)).x).toEqual({ from: 0.25, to: 0.75 });
    expect(PlotGestures.boxed(plot, pane, at(0.5, 0.5), at(0.5, 0.5))).toEqual(plot);
  });

  it("starts a pan with Ctrl, a cursor drag near a cursor and a box elsewhere", () => {
    const at: [number, number] = [(pane?.box.left ?? 0) + (pane?.box.width ?? 0) / 2, 100];
    expect(PlotGestures.press(plot, panes, { at, button: 0, control: true })?.kind).toBe("pan");
    expect(PlotGestures.press(plot, panes, { at, button: 0, control: false })?.kind).toBe("box");
    const [curve] = plot.curves;
    if (curve === undefined) {
      throw new Error("no curve");
    }
    const held = { ...plot, a: { at: 0.5, curve } };
    expect(PlotGestures.press(held, panes, { at, button: 0, control: false })?.kind).toBe("cursor");
  });
});

describe("a table", () => {
  it("shows the row the scroll stands for, to the last of ten million", () => {
    const rows = 10_000_000;
    const tall = Table.tall(rows);
    expect(Table.first(0, 440, rows)).toBe(0);
    expect(Table.first(tall - 440, 440, rows)).toBe(rows - 20);
    expect(Table.first(Table.scrolled(5_000_000, 440, rows), 440, rows)).toBe(5_000_000);
  });

  it("copies every number at full precision, divided by tabs", () => {
    const columns: TableColumn[] = [{ title: "out", unit: "V", column: 0, kind: "curves" }];
    const rows = [Float64Array.of(0, 1e-9), Float64Array.of(1 / 3, 2)];
    expect(Table.copied("time (s)", columns, rows)).toBe("time (s)\tout (V)\n0\t0.3333333333333333\n1e-9\t2");
  });
});

describe("an operating point", () => {
  const reading = (name: string, value: number) => ({ signal: Results.signal(name, "net", [], 0), value });
  const names = (by: "name" | "value", falling: boolean) =>
    ReadingsOrder.sorted([reading("n10", 1), reading("n2", 5)], { by, falling }).map((each) => each.signal.name);

  it("is sorted by name with numbers read, or by value, either way", () => {
    expect(names("name", false)).toEqual(["n2", "n10"]);
    expect(names("value", false)).toEqual(["n10", "n2"]);
    expect(names("value", true)).toEqual(["n2", "n10"]);
    expect(ReadingsOrder.pressed({ by: "name", falling: false }, "name")).toEqual({ by: "name", falling: true });
  });
});
