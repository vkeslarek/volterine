//! What the panel and the plots show: params by their titles.

import { describe, expect, it } from "vitest";

import type { ModuleSpec, ParamSpec } from "../../src/model/Catalog";
import { Curves } from "../../src/model/Curve";
import { Measures } from "../../src/model/Measures";
import { Plot } from "../../src/model/Plot";
import { ReadingsPanel } from "../../src/model/ReadingsPanel";
import { Subjects } from "../../src/model/Subjects";
import { Computed } from "../../src/model/Computed";
import { Picking } from "../../src/model/Picking";
import type { ResultSummary } from "../../src/model/ResultAnswers";
import { ParamList } from "../../src/model/ParamList";
import { Bench } from "./support";

/** Params for the tests. */
class Params {
  /** A numeric param with a title. */
  public static of(name: string, title: string, unit: string): ParamSpec {
    const rest = { writtenType: "Real", default: undefined, condition: undefined, description: "", required: false };
    return { name, title, unit, kind: "real", variants: [], ...rest };
  }
}

/** Results for the tests. */
class Summaries {
  public static of(analysis: "transient" | "ac"): ResultSummary {
    const name = analysis === "ac" ? "frequency" : "time";
    return {
      analysis,
      signals: [],
      scale: { name, unit: analysis === "ac" ? "Hz" : "s", logarithmic: false },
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
  }
}

describe("the panel", () => {
  const offset = Params.of("vo", "Offset", "V or A");
  const module: ModuleSpec = { name: "Wave", ports: [], params: [offset, Params.of("vto", "Threshold voltage", "V")] };

  it("labels a param by title and unit, with the simulator's name beside", () => {
    const [first] = ParamList.all(module, "A").common;
    expect(first === undefined ? "" : ParamList.label(first)).toBe("Offset (A)");
    expect(first === undefined ? "" : ParamList.code(first)).toBe("vo");
    expect(ParamList.code(Params.of("xq", "xq", ""))).toBeUndefined();
  });

  it("finds a param by its title and by its name", () => {
    const list = ParamList.of(module, { ...Bench.part("two"), common: [], sets: {} });
    expect(list.found("thresh").map((each) => each.name)).toEqual(["vto"]);
    expect(list.found("vto").map((each) => each.name)).toEqual(["vto"]);
  });
});

describe("the readings of a plot", () => {
  it("are folded with nothing to read, open at the first and hold what the person did until then", () => {
    const cursor = { at: 1, curve: Curves.computed("v(a)") };
    const plot = Plot.of([]);
    const measured = Measures.added(plot, { kind: "typed", text: "rms(v(a))" });
    const marked = Plot.marked(plot, cursor);
    const states = [plot, { ...plot, a: cursor }, { ...plot, a: cursor, b: cursor }, measured, marked];
    expect(states.map((each) => ReadingsPanel.folded(ReadingsPanel.empty(each)))).toEqual([
      true,
      false,
      false,
      false,
      false,
    ]);
    // Opened by hand while empty it stays open; folded by hand with readings it stays folded while they are there.
    expect(ReadingsPanel.folded(true, { empty: true, folded: false })).toBe(false);
    expect(ReadingsPanel.folded(false, { empty: false, folded: true })).toBe(true);
    expect(ReadingsPanel.folded(false, { empty: true, folded: true })).toBe(false);
  });

  it("write a measurement as its function on its curves and its value, the formula as its title", () => {
    const rise = { name: "mean", title: "Mean", measure: true, curves: 1, required: 0, numbers: [], needs: "any" };
    const plot = Measures.added(Plot.of([]), {
      kind: "picked",
      name: "mean",
      curves: [Curves.computed("v(a)")],
      numbers: [],
    });
    const [measure] = plot.measures;
    if (measure === undefined) {
      throw new Error("a measurement");
    }
    const answer = { kind: "number", value: 4.5, unit: "V", note: undefined } as const;
    expect(ReadingsPanel.line(measure, answer, new Subjects(undefined), [{ ...rise, needs: "any" }])).toMatchObject({
      name: "Mean v(a)",
      title: "mean((v(a)))",
      value: "4.5 V",
      mark: "",
      known: true,
    });
  });
});

describe("the one way to measure", () => {
  it("lists what fits the analysis on each curve, and a formula last", () => {
    const of = (name: string, needs: "any" | "time", curves = 1) => {
      return { name, title: name, measure: true, curves, required: 0, numbers: [], needs };
    };
    const functions = [of("maximum", "any"), of("rise_time", "time"), of("delay", "time", 2)];
    const curves = [Curves.computed("v(a)"), Curves.computed("v(b)")];
    const listed = (analysis: "transient" | "ac") => {
      const summary = { ...Summaries.of(analysis) };
      const fit = Computed.measurements(functions, summary);
      return Picking.list(fit, curves, new Subjects(undefined)).map((group) => group.choices.map((each) => each.key));
    };
    expect(listed("transient")).toEqual([
      ["0 maximum", "0 rise_time", expect.stringMatching(/^0 delay /)],
      ["1 maximum", "1 rise_time", expect.stringMatching(/^1 delay /)],
    ]);
    expect(listed("ac")).toEqual([["0 maximum"], ["1 maximum"]]);
    expect(Picking.FORMULA.title).toBe("A formula…");
  });
});
