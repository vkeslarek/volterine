//! The fast mode: its choice, the plot it is made for, and what is said of it.

import { describe, expect, it } from "vitest";

import { DesignReader, type RunSettings } from "../../src/model/Design";
import { Fast } from "../../src/model/Fast";
import { Json } from "../../src/model/Json";
import type { PlotSight } from "../../src/model/PlotHover";

/** Boards of plots. */
class Boards {
  public static sight(analysis: "transient" | "ac", kind: "curves" | "track", width: number): PlotSight {
    const units = { left: undefined, right: undefined };
    const frame = { kind, box: { left: 0, top: 0, width, height: 100 }, drawn: [], units };
    return { analysis, frames: [frame], panes: [] };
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
    expect(Fast.loses(2e-6)).toBe("Ringing faster than 40 µs a period is damped; edges are one step wide.");
  });
});
