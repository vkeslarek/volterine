//! What is drawn of the analyses of the catalog: reflections on a chart, roots on a plane, and the curves of signals
//! that are nothing of the drawing.

import { describe, expect, it } from "vitest";

import { Curves } from "../../src/model/Curve";
import { ResultCells } from "../../src/model/ResultCells";
import type { Signal } from "../../src/model/ResultAnswers";
import { Scattering } from "../../src/model/Scattering";
import { Subjects } from "../../src/model/Subjects";
import { Reflections } from "../../src/plot/Reflection";
import { RootPlane } from "../../src/plot/RootPlane";

/** The signals of an S-parameter result. */
class Entries {
  public static of(name: string, column: number): Signal {
    const places = { column, phase: column + 1, unwrapped: column + 2 };
    return { name, unit: "", kind: "quantity", ...places, terminals: [], probe: undefined };
  }
}

describe("reflections", () => {
  it("give the impedance they stand for", () => {
    const point = Reflections.of(0.2, 0);
    const found = Reflections.impedance(point, 50);
    expect(found.resistance).toBeCloseTo(75, 9);
    expect(found.reactance).toBeCloseTo(0, 9);
    const quarter = Reflections.impedance(Reflections.of(1, 90), 50);
    expect(quarter.resistance).toBeCloseTo(0, 9);
    expect(quarter.reactance).toBeCloseTo(50, 9);
  });

  it("are the entries of a port on itself", () => {
    expect(["S11", "S21", "S22", "S10_10", "S10_1", "Output noise"].map((name) => Scattering.reflected(name))).toEqual([
      0,
      undefined,
      1,
      9,
      undefined,
      undefined,
    ]);
  });
});

describe("curves of what is nothing of the drawing", () => {
  const signals = [Entries.of("S11", 1), Entries.of("S21", 4), Entries.of("S12", 7), Entries.of("S22", 10)];

  it("start as the transmissions, and are never gone from the drawing", () => {
    const curves = Scattering.first("sp", signals);
    expect(curves.map((curve) => curve.called)).toEqual(["S21", "S12"]);
    const subjects = new Subjects(undefined);
    for (const curve of curves) {
      expect(subjects.has(curve)).toBe(true);
      expect(subjects.signal(curve, signals)?.name).toBe(curve.called);
      expect(subjects.name(curve)).toBe(curve.called);
    }
    expect(Curves.same(Curves.of(Entries.of("S11", 1)), Curves.of(Entries.of("S22", 10)))).toBe(false);
  });

  it("start as the one reflection of one port", () => {
    expect(Scattering.first("sp", [Entries.of("S11", 1)]).map((curve) => curve.called)).toEqual(["S11"]);
  });
});

describe("roots", () => {
  it("are placed with the right half of the plane to the right, and read from the table", () => {
    const roots = ResultCells.roots({
      columns: [],
      rows: [
        ["pole", -100, 50, 1, 0.9],
        ["zero", 100, 0, 1, ""],
      ],
    });
    const plane = new RootPlane(roots);
    const [pole, zero] = roots.map((root) => plane.place(root, 100));
    expect(pole?.[0] ?? 0).toBeLessThan(50);
    expect(pole?.[1] ?? 0).toBeLessThan(50);
    expect(zero?.[0] ?? 0).toBeGreaterThan(50);
    expect(zero?.[1]).toBe(50);
    expect(ResultCells.written(99.96, "%")).toBe("100.0");
  });
});

describe("a complex value", () => {
  it("is written with the prefix and the unit of each part", () => {
    expect(Reflections.written({ resistance: 125, reactance: -0.3534 })).toBe("125 Ω − j353.4 mΩ");
    expect(ResultCells.root({ kind: "pole", re: -0.1, im: 5000 })).toBe("pole at -100 mrad/s + j5 krad/s");
  });
});
