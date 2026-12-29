//! The tracks of digital signals, without a page: the number forms of a bus, what a track shows of its data at any
//! zoom, a pulse thinned into one column, and the frames of a plot that holds curves and levels.

import { describe, expect, it } from "vitest";

import { CursorFacts } from "../../src/model/Readings";
import { Levels } from "../../src/model/Levels";
import { Stepping } from "../../src/model/Stepping";
import { PlotLayout } from "../../src/model/PlotLayout";
import { RangeBar } from "../../src/model/RangeBar";
import { Subjects } from "../../src/model/Subjects";
import type { ResultSummary, Signal } from "../../src/model/ResultAnswers";
import { AxisScale } from "../../src/plot/AxisScale";
import type { Trace } from "../../src/plot/Trace";
import { Tracks, type Track } from "../../src/plot/Track";

const BOX = { left: 0, top: 0, width: 1000, height: 22 };

/** Tracks and signals of the test. */
class Sample {
  /** A thousand columns of a signal that holds 5, with `changed` columns going from 5 to 6. */
  public static columns(changed: readonly number[]): Trace {
    const least = new Float64Array(1000).fill(5);
    const greatest = new Float64Array(1000).fill(5);
    for (const place of changed) {
      greatest[place] = 6;
    }
    return { kind: "columns", span: { from: 0, to: 1, logarithmic: false }, least, greatest };
  }

  public static track(trace: Trace | undefined, bits = 4): Track {
    const written = (value: number) => Levels.written(value, bits);
    return { name: "count", bits, colour: "blue", trace, written };
  }

  public static bands(track: Track): [string, number, number, string | undefined][] {
    const bands = Tracks.bands(track, BOX, new AxisScale({ from: 0, to: 1 }));
    return bands.map(({ kind, left, right, text }) => [kind, Math.round(left), Math.round(right), text]);
  }

  public static signal(name: string, column: number, bits?: number): Signal {
    const shared = { name, unit: "", kind: "quantity" as const, terminals: [], probe: undefined, column };
    return { ...shared, phase: undefined, unwrapped: undefined, ...(bits === undefined ? {} : { bits }) };
  }
}

describe("tracks", () => {
  it("write a bus in each form and a number without a unit to its last digit", () => {
    expect(Levels.written(10, 6)).toBe("0x0A");
    expect(Levels.written(10, 6, "binary")).toBe("0b001010");
    expect(Levels.written(61, 6, "signed")).toBe("-3");
    expect(Levels.written(61, 6, "decimal")).toBe("61");
    expect(Levels.written(2 ** 60, 64)).toBe("≈0x1000000000000000");
    expect(Levels.written(1, 1)).toBe("1");
    expect(CursorFacts.written(123456, "")).toBe("123456");
    expect(Levels.taken("v(q)", 2)).toEqual(["bit(v(q), 0)", "bit(v(q), 1)"]);
  });

  it("show a value while it holds, a pulse as a change however thin, and no value as that", () => {
    expect(Sample.bands(Sample.track(Sample.columns([700])))).toEqual([
      ["value", 0, 700, "0x5"],
      ["changing", 700, 701, undefined],
      ["value", 701, 1000, "0x5"],
    ]);
    const rows: Trace = { kind: "samples", x: new Float64Array([0, 0.5, 0.5, 1]), y: new Float64Array([5, 5, 9, 9]) };
    expect(Sample.bands(Sample.track(rows)).map(([, , , text]) => text)).toEqual(["0x5", "0x9"]);
    // A bus that changes and comes back at one instant keeps a mark there.
    const back: Trace = {
      kind: "samples",
      x: new Float64Array([0, 0.5, 0.5, 0.5, 1]),
      y: new Float64Array([2, 2, 3, 2, 2]),
    };
    expect(Sample.bands(Sample.track(back))).toEqual([
      ["value", 0, 500, "0x2"],
      ["changing", 500, 501, undefined],
      ["value", 500, 1000, "0x2"],
    ]);
    const unknown: Trace = { kind: "samples", x: new Float64Array([0, 1]), y: new Float64Array([NaN, NaN]) };
    expect(Sample.bands(Sample.track(unknown, 1))).toEqual([["none", 0, 1000, "unknown"]]);
  });

  it("of a type with states: a Z in the middle, an X hatched, a bus written bit by bit", () => {
    const states = ["0", "1", "Z", "X"];
    // The lowest bit first: 1, 0, Z, Z.
    const code = 1 + 2 * 16 + 2 * 64;
    expect([Levels.written(code, 4, "hex", states), Levels.written(1 + 4, 2, "binary", states)]).toEqual([
      "ZZ01",
      "0b11",
    ]);
    const rows: Trace = { kind: "samples", x: new Float64Array([0, 0.25, 0.5, 1]), y: new Float64Array([1, 2, 3, 0]) };
    const bit = {
      ...Sample.track(rows, 1),
      states,
      written: (value: number) => Levels.written(value, 1, "hex", states),
    };
    expect(Tracks.line(rows, states)).toMatchObject({ y: new Float64Array([1, 0.5, 0.5, 0]) });
    expect(Sample.bands(bit)).toEqual([["none", 500, 1000, "X"]]);
    // A bus that floats says so in one letter where there is no room for all.
    const floating: Trace = { kind: "samples", x: new Float64Array([0, 0.03]), y: new Float64Array([170, 170]) };
    const bus = {
      ...Sample.track(floating),
      states,
      written: (value: number) => Levels.written(value, 4, "hex", states),
    };
    expect(Sample.bands(bus)).toEqual([["value", 0, 30, "Z"]]);
  });

  it("shorten a long value in its middle, and hold a level from row to row", () => {
    const level = { bits: 32, form: "binary" as const };
    expect(CursorFacts.short("0b10000000000000000000000000000101", { level })).toBe("0b100…0101");
    expect(CursorFacts.short("-3.594 kV/s", {})).toBe("-3.594 kV/s");
    const swept: Trace = { kind: "samples", x: new Float64Array([0, 1, 2]), y: new Float64Array([0, 1, 1]) };
    expect(Tracks.stepped(swept)).toMatchObject({
      x: new Float64Array([0, 1, 1, 2, 2]),
      y: new Float64Array([0, 0, 1, 1, 1]),
    });
  });

  it("list what a signal passed through when it changed several times at one instant", () => {
    const drawn = (name: string, bits: number) => {
      const signal = Sample.signal(name, 0, bits);
      const curve = { subject: { kind: "quantity" as const, name }, called: name, colour: 0 };
      return { curve, name, signal, column: 0, side: "left" as const, unit: "", shownAs: "track" as const };
    };
    const levels = [drawn("glitch", 1), drawn("once", 1), drawn("count", 4)];
    const passed = [
      [0, 1, 0],
      [0, 1],
      [1, 3, 2],
    ];
    expect(Stepping.told("A", levels, passed)).toEqual(["glitch at A: 0 → 1 → 0", "count at A: 0x1 → 0x3 → 0x2"]);
  });

  it("stand under the curves of their plot, or alone", () => {
    const signals = [Sample.signal("out", 0), Sample.signal("clock", 1, 1), Sample.signal("count", 2, 4)];
    const summary: ResultSummary = {
      analysis: "transient",
      signals,
      scale: { name: "time", unit: "s", logarithmic: false },
      run: "1",
      state: "done",
      rows: 2,
      reach: [0, 1],
      readings: [],
      notes: [],
      elapsed: 1,
      stale: false,
      gone: undefined,
      table: undefined,
      references: [],
      superseded: false,
    };
    const plot = (chosen: readonly Signal[]) => ({
      curves: chosen.map((signal, colour) => ({
        subject: { kind: "quantity" as const, name: signal.name },
        called: signal.name,
        colour,
      })),
      wrapped: false,
    });
    const frames = PlotLayout.frames(plot(signals), summary, 800, 400, new Subjects(undefined));
    expect(frames.map((frame) => [frame.kind, frame.box.height])).toEqual([
      ["curves", 302],
      ["track", 22],
      ["track", 22],
    ]);
    const alone = PlotLayout.frames(plot(signals.slice(1)), summary, 800, 400, new Subjects(undefined));
    expect(alone.map((frame) => frame.kind)).toEqual(["track", "track"]);
    // A bus with states is drawn and read from what its wires hold, not from its number.
    const shared = [{ ...Sample.signal("bus", 2, 4), coded: 5, states: ["0", "1", "Z", "X"] }];
    const held = PlotLayout.frames(plot(shared), { ...summary, signals: shared }, 800, 400, new Subjects(undefined));
    expect(PlotLayout.columns(held)).toEqual([5]);
    // The bar of the whole run shows it by its numbers, 3, 5 and 7, and nothing where a wire is X.
    const rows = { x: new Float64Array([0, 0.2, 0.4, 0.8, 1]), y: new Float64Array([5, 17, 255, 21, 21]) };
    const seen = new Map<number, Trace>([[5, { kind: "samples", ...rows }]]);
    const [small] = RangeBar.curves(held[0], seen, new Map(), new AxisScale({ from: 0, to: 1 }), [100, 22]);
    expect(small?.path.replaceAll(/[ML][\d.]+ /g, (start) => start.charAt(0))).toMatch(/^M(\d|\.)+L11\.0M(\d|\.)+L/);
    // A long name keeps all its letters: the frames leave it the room.
    const named = [Sample.signal("bit(v(counter_q), 0)", 3, 1)];
    const roomy = PlotLayout.frames(plot(named), { ...summary, signals: named }, 800, 400, new Subjects(undefined));
    expect(roomy.map((frame) => frame.box.left)).toEqual([144]);
  });
});
