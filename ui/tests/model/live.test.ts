//! The fast mode: its choice, the plot it is made for, and what is said of it.

import { Opening } from "../../src/model/Opening";
import { describe, expect, it } from "vitest";

import { DesignReader, type RunSettings } from "../../src/model/Design";
import { Fast } from "../../src/model/Fast";
import { FastWords, type FastMark } from "../../src/model/FastWords";
import { Json } from "../../src/model/Json";
import { PlotLayout } from "../../src/model/PlotLayout";
import { RunWords } from "../../src/model/RunWords";
import type { Run } from "../../src/model/State";
import type { PlotSight } from "../../src/model/PlotHover";
import { AxisScale } from "../../src/plot/AxisScale";
import { CursorFacts } from "../../src/model/Readings";
import { Corners, type PanePicture } from "../../src/plot/Picture";

/** Boards of plots. */
class Boards {
  public static sight(analysis: "transient" | "ac", kind: "curves" | "track", width: number): PlotSight {
    const units = { left: undefined, right: undefined };
    const frame = { kind, box: { left: 0, top: 0, width, height: 100 }, drawn: [], units };
    return { analysis, frames: [frame], panes: [] };
  }
}

/** A pane of one curve over `span` seconds across a thousand pixels. */
class Panes {
  public static of(span: number): PanePicture {
    const x = new AxisScale({ from: 0, to: span });
    const trace = { kind: "samples", x: Float64Array.of(0, span), y: Float64Array.of(0, 1) } as const;
    const left = { scale: x, ticks: [], unit: "V", title: "" };
    const box = { left: 0, top: 0, width: 1000, height: 100 };
    return { box, x, ticks: [], labelled: true, left, right: undefined, curves: [{ trace, side: "left", colour: "" }] };
  }
}

describe("the fast mode", () => {
  it("is made for the widest curve plot of the transient, in device pixels", () => {
    expect(Fast.columns([], 2)).toBeUndefined();
    const sights = [
      Boards.sight("transient", "curves", 300),
      Boards.sight("transient", "curves", 640),
      Boards.sight("transient", "track", 900),
      Boards.sight("ac", "curves", 1200),
    ];
    expect(Fast.columns(sights, 1.5)).toBe(960);
  });

  it("is offered to a run that does a transient, and a precise one says nothing of it", () => {
    const empty = DesignReader.empty().run;
    const transient: RunSettings = { ...empty, analysis: "transient" };
    expect(Fast.applies({ ...empty, analysis: "ac" })).toBe(false);
    expect(Fast.applies({ ...empty, analysis: "op", ticked: ["op", "transient"] })).toBe(true);
    const fast = { ...transient, transient: Fast.set(transient, true) };
    expect(Fast.chosen(fast)).toBe(true);
    expect(Fast.set(fast, false)).toEqual(transient.transient);
    const read = DesignReader.read(new Json({ ...DesignReader.empty(), run: fast }));
    expect(read.run.transient).toEqual(fast.transient);
    expect(Fast.loses(2e-6)).toMatch(/^ringing faster than 40 µs a period is damped; .* the mean or the RMS /);
  });

  it("says of a fast result what Piperine counted, and that a run cut short gave no report", () => {
    const mark = FastWords.mark(
      new Json({
        step: 2e-6,
        short_levels: [["Top.ck", 1e-6]],
        report: {
          untested_steps: 40,
          steps: 100,
          untested_time: 0.25,
          close_points: 2,
          closest: 5e-7,
          pulses: 3,
          first_pulse: { time: 1e-3, path: "ck" },
        },
      }),
    );
    expect(FastWords.badge(mark)).toBe("Fast · 2 µs");
    expect(FastWords.sentences(mark)).toEqual([
      "40 of its 100 steps, 25 % of its time, were taken without checking their error.",
      "3 pulses shorter than the fast step, first at 1 ms on ck.",
      "2 instants came closer together than 2 µs, the closest 500 ns apart: each such pair is drawn as one step.",
      "Top.ck stayed at one level for as little as 1 µs: a pulse shorter than the detail delivers the wrong energy.",
      "What holds: every switching instant, duty and delay; averages of voltages a capacitor smooths; slow envelopes.",
      `What does not: ${Fast.loses(2e-6)}`,
    ]);
    const cut: FastMark = { step: 2e-6, report: undefined, shortLevels: [] };
    expect(FastWords.sentences(cut)[0]).toBe("Piperine gave no report of this run: it did not get to its end.");
    // What is taken out or read between the cursors says so too; how far apart the cursors stand is no number of the run.
    expect(FastWords.scale("time (s)", mark)).toBe("time (s) (fast run, smallest detail 2e-6 s)");
    const reading = { key: "", name: "", unit: "V", colour: 0, a: 1, b: 3, holdsA: true, holdsB: true };
    const facts = CursorFacts.between(1e-3, 3e-3, "s", [reading], mark);
    expect(facts.map((fact) => fact.text)).toEqual(["2 ms", "~2 V", "~1 kV/s", "500 Hz"]);
    expect([FastWords.about("5 V", mark), FastWords.about("—", mark), FastWords.about("5 V", undefined)]).toEqual([
      "~5 V",
      "—",
      "5 V",
    ]);
  });

  it("marks the picture of a plot, and its points once a pixel is shorter than the detail", () => {
    const mark: FastMark = { step: 2e-6, report: undefined, shortLevels: [] };
    const ink = { text: "", line: "", font: "" };
    const picture = (span: number, fast?: FastMark) => PlotLayout.picture([Panes.of(span)], [1000, 100], 1, ink, fast);
    expect(picture(1e-4).mark).toBeUndefined();
    expect(picture(2e-3, mark).mark).toBe("Fast · 2 µs");
    expect(Corners.of(picture(2e-3, mark))).toEqual([[996, 3]]);
    // A picture of logic tracks alone says it too, over the first of them.
    const track = { name: "ck", bits: 1, colour: "", trace: undefined, written: String };
    const tracks = [{ ...Panes.of(2e-3), track }];
    expect(Corners.of(PlotLayout.picture(tracks, [1000, 100], 1, ink, mark))).toEqual([[996, -14]]);
    expect(picture(2e-3, mark).panes[0]?.curves[0]?.marked).toBeUndefined();
    expect(picture(1e-4, mark).panes[0]?.curves[0]?.marked).toBe(true);
  });

  it("is spoken to by what its stage takes", () => {
    const run = (state: "running" | "paused", stage: string, analysis: "transient" | "dc"): Run => {
      const status = { state, stage, elapsed: 0, share: undefined, issues: [] };
      return { directory: "", checking: false, analysis, job: 1, status };
    };
    expect(RunWords.offers(run("running", "compiling", "transient"))).toEqual(["cancel"]);
    expect(RunWords.offers(run("running", "running", "transient"))).toEqual(["pause", "stop"]);
    expect(RunWords.offers(run("paused", "running", "transient"))).toEqual(["continue", "stop"]);
    expect(RunWords.offers(run("running", "running", "dc"))).toEqual(["stop"]);
  });

  it("follows a run while the plot keeps the range it followed from, and no longer", () => {
    const x = { from: 1, to: 3 };
    const summary = { reach: [0, 10] } as const;
    const followed = (plot: { x?: typeof x; follow?: typeof x }) =>
      PlotLayout.followed({ x: plot.x, follow: plot.follow }, summary);
    expect(followed({ x, follow: x })).toEqual({ from: 8, to: 10 });
    expect(followed({ x: { ...x }, follow: x })).toBeUndefined();
    expect(followed({ x })).toBeUndefined();
  });

  it("says the pace reached, and when the machine cannot keep the one asked", () => {
    expect(RunWords.PACES.slice(0, 4)).toEqual([1e-6, 2e-6, 5e-6, 1e-5]);
    expect(RunWords.reached(2.1e-3, undefined)).toBe("2.1 ms/s");
    expect(RunWords.reached(4e-4, 1e-3)).toBe("as fast as it can: 400 µs/s of 1 ms/s asked");
    expect(RunWords.reached(9.8e-4, 1e-3)).toBe("980 µs/s");
  });
});

describe("the panel of a mark", () => {
  it("is placed whole inside the window, wherever its mark is", () => {
    const corner = (left: number, top: number) =>
      Opening.corner({ left, right: left + 20, top, bottom: top + 20 }, 300, 200, { width: 1000, height: 600 });
    // Below and ending where the mark ends; above near the foot; starting at the mark near the left edge.
    expect(corner(500, 100)).toEqual({ top: 120, left: 220 });
    expect(corner(970, 560)).toEqual({ top: 360, left: 690 });
    expect(corner(5, 100)).toEqual({ top: 120, left: 5 });
    expect(
      Opening.corner({ left: 5, right: 25, top: 100, bottom: 120 }, 300, 200, { width: 310, height: 250 }),
    ).toEqual({ top: 50, left: 5 });
  });
});
