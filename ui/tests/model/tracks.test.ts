//! The tracks of digital signals, without a page: the number forms of a bus, what a track shows of its data at any
//! zoom, a pulse thinned into one column, and the frames of a plot that holds curves and levels.

import { describe, expect, it } from "vitest";

import { CursorFacts } from "../../src/model/Readings";
import { Levels } from "../../src/model/Levels";
import { PlotLayout } from "../../src/model/PlotLayout";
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
    return { name: "count", bits, undriven: trace === undefined, colour: "blue", trace, written };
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
    const unknown: Trace = { kind: "samples", x: new Float64Array([0, 1]), y: new Float64Array([NaN, NaN]) };
    expect(Sample.bands(Sample.track(unknown, 1))).toEqual([["none", 0, 1000, "unknown"]]);
    expect(Sample.bands(Sample.track(undefined, 1))).toEqual([["none", 0, 1000, "not driven"]]);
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
  });
});
