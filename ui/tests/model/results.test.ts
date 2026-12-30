//! The plot without a page: ticks, zoom and pan, a peak in the raster, the cursors' readouts and curves over renames.

import { describe, expect, it } from "vitest";

import { AxisForm } from "../../src/model/AxisForm";
import { Board } from "../../src/model/Board";
import { Computed } from "../../src/model/Computed";
import { Curves, type CurveName } from "../../src/model/Curve";
import { DesignReader, type Design } from "../../src/model/Design";
import { Fields } from "../../src/model/Fields";
import { Subjects } from "../../src/model/Subjects";
import { Instrument } from "../../src/model/Instrument";
import { Scope } from "../../src/model/Scope";
import { Plot } from "../../src/model/Plot";
import { Measures } from "../../src/model/Measures";
import { OverlayMarks } from "../../src/model/Overlay";
import { Legend } from "../../src/model/Legend";
import { PlotGestures } from "../../src/model/PlotGestures";
import { PlotLayout } from "../../src/model/PlotLayout";
import { PlotLimits } from "../../src/model/PlotLimits";
import { ResultRow } from "../../src/model/ResultRow";
import { ReadingsOrder } from "../../src/model/ReadingsOrder";
import { CursorFacts } from "../../src/model/Readings";
import type { ResultSummary, Signal } from "../../src/model/ResultAnswers";
import { Table, type TableColumn } from "../../src/model/Table";
import { AxisScale } from "../../src/plot/AxisScale";
import { Json } from "../../src/model/Json";
import { Keys } from "../../src/model/Keys";
import { States } from "../../src/model/State";
import { Studio } from "../../src/model/Studio";
import { Results as Shown } from "../../src/model/Results";
import { RunWords } from "../../src/model/RunWords";
import { Raster } from "../../src/plot/Raster";
import { Traces, type Columns } from "../../src/plot/Trace";
import { Bench as ModelBench } from "./support";

/** Results for the tests. */
class Results {
  /** A signal recorded as column `column`. */
  public static signal(name: string, kind: Signal["kind"], terminals: string[], column: number): Signal {
    const unit = kind === "current" ? "A" : "V";
    const probe = kind === "net" ? undefined : name;
    return { name, unit, kind, terminals, probe, column, phase: undefined, unwrapped: undefined };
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
      superseded: false,
      table: undefined,
      references: [],
    };
  }
}

describe("the row of tabs of the results", () => {
  const made = (run: string, number: number, analysis: ResultSummary["analysis"] = "transient"): ResultSummary => ({
    ...Results.of([]),
    analysis,
    run,
    number,
    bytes: 1024 ** 3,
  });

  it("stands in run order, names each result, and brings the right neighbour of a closed front one, else the left", () => {
    const list = [made("3", 2), made("2", 1, "ac"), made("10", 3)];
    expect(ResultRow.ordered(list).map((each) => ResultRow.title(each))).toEqual([
      "AC 1",
      "Transient 2",
      "Transient 3",
    ]);
    expect(ResultRow.title({ ...made("1", 1), name: "no load" })).toBe("no load");
    expect(ResultRow.neighbour(list, ["3"], "3")?.run).toBe("10");
    expect(ResultRow.neighbour(list, ["10"], "10")?.run).toBe("3");
    expect(ResultRow.neighbour(list, ["2"], "3")).toBeUndefined();
    expect(ResultRow.older(list)).toEqual(["3"]);
    expect(ResultRow.much(list)).toBe(true);
    expect([ResultRow.parted("Transient 12"), ResultRow.parted("ripple")]).toEqual([
      ["Transient ", "12"],
      ["ripple", ""],
    ]);
  });
});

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
    // The pane is kept for the next drawing: what it says it drew is all there is to empty.
    const [first, rows] = raster.drawn();
    const inside = raster.pixels.subarray(first * 100, (first + rows) * 100);
    expect(inside.filter((pixel) => pixel === 7).length).toBe(raster.pixels.filter((pixel) => pixel === 7).length);
    raster.clear();
    expect([raster.drawn(), raster.pixels.some((pixel) => pixel !== 0)]).toEqual([[0, 0], false]);
  });

  it("on a logarithmic axis runs to the foot where a curve goes below zero, and stands on no edge out of view", () => {
    const level = (low: number, high: number): Columns => ({
      ...spike(0, 4),
      least: new Float64Array(4).fill(low),
      greatest: new Float64Array(4).fill(high),
    });
    const across = new AxisScale({ from: 0, to: 1 });
    const decades = new AxisScale({ from: 1, to: 100 }, true);
    const raster = new Raster(4, 11);
    raster.fill(level(-10, 10), across, decades, 7, 1);
    expect([raster.drawn(), raster.pixels.filter((pixel) => pixel === 7).length]).toEqual([[5, 6], 24]);
    raster.clear();
    for (const [low, high] of [
      [1e3, 1e4],
      [-2, -1],
      [0.01, 0.1],
    ] as const) {
      raster.fill(level(low, high), across, decades, 7, 1);
    }
    expect([raster.drawn(), raster.pixels.some((pixel) => pixel !== 0)]).toEqual([[0, 0], false]);
  });

  it("reaches only what is in view", () => {
    const trace = spike(90, 100);
    expect(Traces.reach(trace, new AxisScale({ from: 0, to: 0.5 }))).toEqual([0, 0]);
    expect(Traces.reach(trace, new AxisScale({ from: 0.5, to: 1 }))).toEqual([0, 1]);
  });
});

describe("the cursors", () => {
  const reading = { key: "vout", name: "vout", unit: "V", colour: 0, a: 1, b: 3, holdsA: true, holdsB: true };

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

/** A drawing for the choices of curves: R1 then C1 to ground, a probe on the output and one on the current. */
class Drawn {
  public static readonly design: Design = Drawn.of();

  private static of(): Design {
    let design = ModelBench.laid(DesignReader.empty(), "two", [0, 0]);
    design = ModelBench.laid(design, "two", [12, 0]);
    design = ModelBench.sheet(design).wired([[3, 0, 9, 0]]);
    const sheet = ModelBench.sheet(design);
    const [first, second] = design.components.map((component) => component.id);
    return {
      ...sheet.labelled([6, 0], "out").design,
      probes: [
        { id: "p1", name: "vout", measures: "voltage", at: [6, 0] },
        { id: "p2", name: "iout", measures: "current", terminal: `${design.components[0]?.name ?? ""}.p` },
        { id: "p3", name: "again", measures: "voltage", at: [3, 0] },
      ],
      labels: [{ name: "out", at: [6, 0] }],
      components: design.components.map((component) => ({
        ...component,
        id: component.id === first ? "r1" : component.id === second ? "r2" : component.id,
      })),
    };
  }

  public static subjects(design: Design = Drawn.design): Subjects {
    return new Subjects(ModelBench.sheet(design));
  }

  /** The signals a run of `design` as it is records. */
  public static signals(): Signal[] {
    const out = ["r1.n", "r2.p"];
    return [
      { ...Results.signal("vout", "voltage", out, 0), probe: "p1" },
      { ...Results.signal("iout", "current", ["r1.p"], 1), probe: "p2" },
      Results.signal("out", "net", out, 0),
      Results.signal("R1.p", "net", ["r1.p"], 2),
    ];
  }

  public static probe(place: number): CurveName {
    const probe = Drawn.design.probes[place];
    if (probe === undefined) {
      throw new Error(`the drawing has no probe ${String(place)}`);
    }
    return Subjects.probe(probe);
  }
}

describe("a curve", () => {
  const signals = Drawn.signals();
  const subjects = Drawn.subjects();
  const vout = Drawn.probe(0);
  const iout = Drawn.probe(1);
  const again = Drawn.probe(2);
  const out: CurveName = { subject: { kind: "net", terminals: ["r1.n", "r2.p"], label: "out" }, called: "out" };

  it("of a probe follows the probe to another net", () => {
    const moved = {
      ...Drawn.design,
      probes: [{ id: "p1", name: "vout", measures: "voltage" as const, at: [-3, 0] as const }],
    };
    expect(Drawn.subjects(moved).signal(vout, signals)?.column).toBe(2);
    expect(subjects.signal(vout, signals)?.column).toBe(0);
  });

  it("is called what its probe, its net or its part is called now", () => {
    const renamed = {
      ...Drawn.design,
      probes: Drawn.design.probes.map((probe) => (probe.id === "p1" ? { ...probe, name: "output" } : probe)),
      labels: [{ name: "filtered", at: [6, 0] as const }],
    };
    const now = Drawn.subjects(renamed);
    expect([now.name(vout), now.name(out)]).toEqual(["output", "filtered"]);
    const relabelled = { ...Drawn.design, labels: [] };
    expect(Drawn.subjects(relabelled).name(out)).toBe(`${Drawn.design.components[0]?.name ?? ""}.n`);
  });

  it("of each probe is a channel of the scope by itself, until it is taken off", () => {
    const summary = Results.of(signals);
    const channels = (removed: string[]) => Instrument.channels(summary, { ...Scope.NEW, removed }, subjects);
    const all = channels([]);
    expect(all.map((each) => [each.name, each.digital])).toEqual([
      ["vout", false],
      ["iout", false],
    ]);
    expect(channels([all[0]?.key ?? ""]).map((each) => each.name)).toEqual(["iout"]);
  });

  it("of a current probe goes on when its part is renamed", () => {
    const [part] = Drawn.design.components;
    if (part === undefined) {
      throw new Error("no part");
    }
    const renamed = Fields.renamedComponent(ModelBench.sheet(Drawn.design), part, "Rs");
    if ("fault" in renamed) {
      throw new Error(renamed.fault);
    }
    expect(Drawn.subjects(renamed.design).signal(iout, signals)?.column).toBe(1);
  });

  it("of a part is not shown on a copy of it, which is said to have no current recorded", () => {
    const studio = new Studio({
      call: () => Promise.reject(new Error("no core")),
      chooseFolder: undefined,
      bytes: () => Promise.resolve(new Float64Array()),
      guardClosing: () => () => undefined,
    });
    const tab = States.tab("/p", Drawn.design);
    const results = {
      ...tab.results,
      list: [Results.of(Drawn.signals())],
      shown: "transient" as const,
      board: Board.added(tab.results.board, "transient", "curves", Plot.of([])),
    };
    studio.store.set({ catalog: ModelBench.catalog(), tabs: [{ ...tab, results }], active: "/p" });
    const [part] = Drawn.design.components;
    studio.store.update({ selection: new Set(part === undefined ? [] : [Keys.component(part)]) }, "/p");
    studio.editing.copy();
    const { clipboard } = studio.store.get();
    if (clipboard !== undefined) {
      studio.editing.drop(clipboard, [30, 0]);
    }
    const sheet = studio.store.sheet();
    const copied = sheet?.design.components.at(-1);
    if (sheet === undefined || part === undefined || copied === undefined || copied.name === part.name) {
      throw new Error("nothing was copied");
    }
    const curves = () => Shown.plot(studio.store.tab())?.curves.length;
    studio.results.plotElement(sheet, Keys.component(copied));
    expect([curves(), studio.store.get().notice]).toEqual([
      0,
      `No current of ${copied.name} was recorded: put a current probe on it and run again.`,
    ]);
    studio.results.plotElement(sheet, Keys.component(part));
    expect(curves()).toBe(1);
  });

  it("asks where it spends its scale once: a curve added to a plot asks for itself alone", async () => {
    const asked: unknown[] = [];
    const studio = new Studio({
      call: () => Promise.reject(new Error("no core")),
      chooseFolder: undefined,
      bytes: (_, commandArguments) => {
        asked.push(commandArguments["columns"]);
        const columns = Array.isArray(commandArguments["columns"]) ? commandArguments["columns"].length : 0;
        return Promise.resolve(new Float64Array(4 * columns));
      },
      guardClosing: () => () => undefined,
    });
    const summary = Results.of(Drawn.signals());
    const first = await studio.results.spreads("/p", summary, [0], false, 1);
    const both = await studio.results.spreads("/p", summary, [0, 1], false, 1);
    expect([asked, [...first.keys()], [...both.keys()]]).toEqual([[[0], [1]], [0], [0, 1]]);
  });

  it("asks a measurement shown in two places once", async () => {
    let asked = 0;
    const studio = new Studio({
      call: () => {
        asked += 1;
        return Promise.resolve(new Json({ number: { value: 2, unit: "V" } }));
      },
      chooseFolder: undefined,
      bytes: () => Promise.resolve(new Float64Array()),
      guardClosing: () => () => undefined,
    });
    const target = { directory: "/p", summary: Results.of(Drawn.signals()), design: Drawn.design };
    const both = await Promise.all([1, 2].map(() => studio.computing.measure(target, "mean(vout)")));
    await studio.computing.measure(target, "mean(vout)", [0, 0.5]);
    expect([asked, both.map((answer) => answer.kind)]).toEqual([2, ["number", "number"]]);
  });

  it("is written between quotes in a text when its name is not a plain word", () => {
    const probes = Drawn.design.probes.map((each) => (each.name === "vout" ? { ...each, name: "my out [1]" } : each));
    const subjects = Drawn.subjects({ ...Drawn.design, probes });
    const curve = { subject: { kind: "probe", id: "p1" }, called: "vout", colour: 0 } as const;
    const asked = { kind: "picked", name: "rms", curves: [curve], numbers: [] } as const;
    expect(Measures.text({ id: 1, between: false, asked }, subjects)).toBe('rms("my out [1]")');
  });

  it("is offered the measurements that fit its analysis", () => {
    const needs = ["any", "time", "response", "density"] as const;
    const functions = needs.map((each) => ({
      name: each,
      title: each,
      measure: true,
      curves: 1,
      numbers: [],
      required: 0,
      needs: each,
    }));
    const offered = (analysis: ResultSummary["analysis"], unit: string) => {
      const summary = { ...Results.of([]), analysis, scale: { name: "x", unit, logarithmic: false } };
      return Computed.measurements(functions, summary).map((each) => each.name);
    };
    expect([offered("transient", "s"), offered("ac", "Hz"), offered("noise", "Hz")]).toEqual([
      ["any", "time"],
      ["any", "response"],
      ["any", "density"],
    ]);
  });

  it("is said to be gone with its probe, and is back at undo", () => {
    const deleted = { ...Drawn.design, probes: [] };
    const [entry] = Legend.entries([{ ...vout, colour: 2 }], signals, Drawn.subjects(deleted));
    expect([entry?.name, entry?.missing, entry?.curve.colour]).toEqual(["vout", "removed from the drawing", 2]);
    expect(Legend.entries([{ ...vout, colour: 2 }], signals, subjects)[0]?.missing).toBeUndefined();
    // A probe renamed and then deleted is said by the name it had last.
    const renamed = Plot.named(Plot.of([{ ...vout, called: "old", colour: 0 }]), subjects);
    expect(renamed.curves[0]?.called).toBe("vout");
  });

  it("goes from the plots at a new result, which shows the probes when nothing else lives", () => {
    const gone = { subject: { kind: "probe" as const, id: "gone" }, called: "old", colour: 3 };
    const board = Board.started(Board.of([], "read"), "transient", Plot.of([gone]));
    const probes = [{ ...vout, colour: 0 }];
    const revived = (from: typeof board) => Board.revived(from, "transient", (curve) => subjects.has(curve), probes);
    expect(revived(board).cards[0]?.curves).toEqual(probes);
    const both = Board.started(Board.of([], "read"), "transient", Plot.of([gone, { ...vout, colour: 1 }]));
    expect(revived(both).cards[0]?.curves).toEqual([{ ...vout, colour: 1 }]);
    expect(revived(revived(both))).toEqual(revived(both));
  });

  it("stays in the legend, said to be missing, when the result lacks it", () => {
    const [entry] = Legend.entries([{ ...vout, colour: 0 }], [], subjects);
    expect([entry?.name, entry?.missing]).toEqual(["vout", "not in this result"]);
  });

  it("is one for each of two probes on one net, and both go at a press on the net", () => {
    let plot = Plot.probed(Plot.of([]), vout, subjects);
    plot = Plot.probed(plot, again, subjects);
    expect(plot.curves.map((curve) => subjects.name(curve))).toEqual(["vout", "again"]);
    expect(Plot.removed(plot, vout).curves.map((curve) => subjects.name(curve))).toEqual(["again"]);
    expect(Plot.switched(plot, out, subjects).curves).toEqual([]);
  });

  it("of a net gives its place to the probe laid on it", () => {
    let plot = Plot.added(Plot.of([]), out);
    plot = { ...plot, a: { at: 0.5, curve: out } };
    plot = Plot.probed(plot, vout, subjects);
    expect(plot.curves.map((curve) => [subjects.name(curve), curve.colour])).toEqual([["vout", 0]]);
    expect(plot.a?.curve).toEqual(vout);
  });

  it("starts with the probes, else with the labelled nets", () => {
    const [, current, net, made] = signals;
    if (current === undefined || net === undefined || made === undefined) {
      throw new Error("no signals");
    }
    expect(Curves.first([net, current]).map((curve) => curve.called)).toEqual(["iout"]);
    expect(Curves.first([made, net]).map((curve) => curve.called)).toEqual(["out"]);
  });

  it("is put in a plot once, with the least free colour, and taken out with its cursors", () => {
    let plot = Plot.added(Plot.of([]), out);
    plot = Plot.added(plot, out);
    plot = Plot.added(plot, iout);
    expect(plot.curves.map((curve) => curve.colour)).toEqual([0, 1]);
    plot = { ...plot, a: { at: 0.5, curve: out } };
    plot = Plot.toggled(plot, out);
    expect([plot.curves.map((curve) => curve.called), plot.a]).toEqual([["iout"], undefined]);
  });

  it("is read under the name the legend gives it", () => {
    const plot = Plot.of([{ ...out, called: "old", colour: 0 }]);
    const [frame] = PlotLayout.frames(plot, Results.of(signals), 800, 300, subjects);
    expect(frame?.drawn.map((drawn) => drawn.name)).toEqual(["out"]);
  });

  it("of another unit goes to the right axis", () => {
    const plot = Plot.of([
      { ...iout, colour: 0 },
      { ...vout, colour: 1 },
    ]);
    const [frame] = PlotLayout.frames(plot, Results.of(signals), 800, 300, subjects);
    expect(frame?.drawn.map((drawn) => [drawn.unit, drawn.side])).toEqual([
      ["A", "right"],
      ["V", "left"],
    ]);
  });
});

describe("a value that is not there", () => {
  it("is written as a dash, a zero in decibels as -inf, and neither gives a difference", () => {
    expect(PlotLayout.shown("magnitude", 0)).toBe(-Infinity);
    expect(CursorFacts.written(-Infinity, "dB")).toBe("-inf dB");
    // A number without end reads apart from no number at all.
    expect([Infinity, Number.NaN].map((value) => Table.cell(value, { unit: "V", kind: "curves" }))).toEqual([
      "inf V",
      "—",
    ]);
    const reading = { key: "a", name: "a", unit: "V", colour: 0, a: 1, b: Number.NaN, holdsA: true, holdsB: true };
    const facts = CursorFacts.between(1e-3, 3e-3, "s", [reading]);
    expect(facts.map((fact) => fact.text)).toEqual(["2 ms", "—", "—", "500 Hz"]);
  });

  it("is a gap in the raster, and the other values of its column of pixels still show", () => {
    const columns: Columns = {
      kind: "columns",
      span: { from: 0, to: 1, logarithmic: false },
      least: Float64Array.of(-Infinity, -Infinity),
      greatest: Float64Array.of(-Infinity, 0.5),
    };
    const raster = new Raster(2, 10);
    const unit = new AxisScale({ from: 0, to: 1 });
    raster.fill(columns, unit, unit, 7, 1);
    const painted = (pixel: number) => Array.from({ length: 10 }, (_, row) => raster.pixels[row * 2 + pixel]);
    expect(painted(0)).not.toContain(7);
    expect(painted(1)).toContain(7);
  });

  it("has a slope in decibels without a prefix", () => {
    const reading = { key: "a", name: "a", unit: "dB", colour: 0, a: 0, b: -20, holdsA: true, holdsB: true };
    const facts = CursorFacts.between(0, 1000, "Hz", [reading]);
    expect(facts[2]?.text).toBe("-0.02 dB/Hz");
  });
});

describe("a plot under the pointer", () => {
  const summary = Results.of([Drawn.signals()[0] ?? Results.signal("out", "net", [], 0)]);
  const plot = Plot.of(Curves.first(summary.signals));
  const frames = PlotLayout.frames(plot, summary, 700, 300, Drawn.subjects());
  const panes = PlotLayout.panes(plot, summary, frames, new Map(), ["red"]);
  const [pane] = panes;

  it("zooms in x at the wheel, in y with Shift and over an axis", () => {
    const middle: [number, number] = [(pane?.box.left ?? 0) + (pane?.box.width ?? 0) / 2, 100];
    const wheeled = PlotGestures.wheeled(plot, panes, middle, { factor: 2, vertical: false }, PlotLimits.NONE);
    expect([wheeled.x, wheeled.y]).toEqual([{ from: 0.25, to: 0.75 }, {}]);
    expect(
      Object.keys(PlotGestures.wheeled(plot, panes, middle, { factor: 2, vertical: true }, PlotLimits.NONE).y),
    ).toEqual(["V"]);
    expect(
      Object.keys(PlotGestures.wheeled(plot, panes, [10, 100], { factor: 2, vertical: false }, PlotLimits.NONE).y),
    ).toEqual(["V"]);
    expect(Plot.fitted(wheeled).x).toBeUndefined();
  });

  it("zooms to a box, and a click zooms nothing", () => {
    if (pane === undefined) {
      throw new Error("no pane");
    }
    const { box } = pane;
    const at = (x: number, y: number): [number, number] => [box.left + x * box.width, box.top + y * box.height];
    expect(PlotGestures.boxed(plot, pane, at(0.25, 0.5), at(0.75, 0.5), PlotLimits.NONE).x).toEqual({
      from: 0.25,
      to: 0.75,
    });
    expect(PlotGestures.boxed(plot, pane, at(0.5, 0.5), at(0.5, 0.5), PlotLimits.NONE)).toEqual(plot);
  });

  it("starts a pan with Ctrl, a cursor drag near a cursor and a box elsewhere", () => {
    const at: [number, number] = [(pane?.box.left ?? 0) + (pane?.box.width ?? 0) / 2, 100];
    expect(PlotGestures.press(plot, panes, { at, button: 0, control: true, shift: false }, "zoom")?.kind).toBe("pan");
    const press = { at, button: 0, control: false, shift: false };
    expect(
      (["move", "zoom", "a", "b", "marker"] as const).map((tool) => PlotGestures.press(plot, panes, press, tool)),
    ).toMatchObject([
      { kind: "pan" },
      { kind: "box" },
      { kind: "put", what: "a" },
      { kind: "put", what: "b" },
      { kind: "put", what: "marker" },
    ]);
    const [curve] = plot.curves;
    if (curve === undefined) {
      throw new Error("no curve");
    }
    const held = { ...plot, a: { at: 0.5, curve } };
    const kinds = (shift: boolean) =>
      (["move", "zoom", "marker"] as const).map(
        (tool) => PlotGestures.press(held, panes, { ...press, shift }, tool)?.kind,
      );
    // A marker goes on the line of a cursor too, and Shift takes a box with any tool.
    expect([kinds(false), kinds(true)]).toEqual([
      ["cursor", "cursor", "put"],
      ["box", "box", "box"],
    ]);
    // Its name goes a line under the cursor's, so that both are read.
    const marked = { ...held, markers: [{ name: "M1", at: 0.5, curve }] };
    const names = OverlayMarks.of(marked, frames, panes, new Map(), new Map()).map((mark) => mark.nameAt - mark.top);
    expect(names).toEqual([12, 25]);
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
    const columns: TableColumn[] = [
      { title: "out", unit: "V", column: 0, kind: "curves", own: "V" },
      { title: "in", unit: "A", column: 1, kind: "curves", own: "A" },
    ];
    const rows = [Float64Array.of(0, 1e-9), Float64Array.of(1 / 3, 2), Float64Array.of(4, 5)];
    expect(Table.copied("time (s)", columns, rows)).toBe(
      "time (s)\tout (V)\tin (A)\n0\t0.3333333333333333\t4\n1e-9\t2\t5",
    );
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

describe("a run under way", () => {
  it("says its share and the time left, and that it compiles only while it does", () => {
    const at = (share: number | undefined, elapsed: number, stage = "running") => ({
      directory: "/p",
      checking: false,
      analysis: undefined,
      job: 1,
      status: { state: "running" as const, stage, elapsed, share, issues: [] },
      since: { elapsed: 30, share: 0 },
    });
    const runs = [at(undefined, 9, "compiling"), at(0, 30), at(0.1, 40), at(0.9, 120)];
    expect(runs.map((run) => [RunWords.progress(run), RunWords.compiling(run)])).toEqual([
      [undefined, true],
      ["0 %", false],
      ["10 %, 2 min left", false],
      ["90 %, 10 s left", false],
    ]);
  });
});
