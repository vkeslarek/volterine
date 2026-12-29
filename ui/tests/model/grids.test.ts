/** The grid of a table: its text, the paste from a spreadsheet, the rows, the faults at their cells and its pictures. */

import { describe, expect, it } from "vitest";

import type { GridRules } from "../../src/model/Catalog";
import { ParamGrid, type GridContext } from "../../src/model/ParamGrid";
import { TablePicture } from "../../src/model/TablePicture";

const RULES: GridRules = { columns: ["x", "y"], rising: false, fromZero: false, least: 0, blank: false, states: false };

/** A component whose settings and other tables say these numbers. */
class Saying {
  public static numbers(numbers: Readonly<Record<string, number>>): GridContext {
    return { setting: (name) => numbers[name], rows: (name) => numbers[name] };
  }

  public static faults(grid: ParamGrid, rules: Partial<GridRules>, numbers: Record<string, number> = {}): string[] {
    const found = grid.faults({ ...RULES, ...rules }, Saying.numbers(numbers));
    return found.map((fault) => `${String(fault.row ?? "-")} ${String(fault.column ?? "-")} ${fault.said}`);
  }
}

describe("a table's grid", () => {
  it("reads and writes each kind of text", () => {
    for (const [kind, text] of [
      ["points", "0 0, 1m 5"],
      ["matrix", "0 1; -1 -2"],
      ["numbers", "1 2 3"],
      ["bits", "0110"],
    ] as const) {
      expect(ParamGrid.read(kind, text).written()).toBe(text);
    }
    expect(ParamGrid.read("points", "0 0, 1 1").with(1, 1, " 2 k ").written()).toBe("0 0, 1 2k");
    expect(ParamGrid.read("points", "0 0").with(0, 0, " ").written()).toBe("0 0");
  });

  it("takes what is pasted from a spreadsheet, and grows", () => {
    const pasted = ParamGrid.read("points", "0 0, 1 1").pasted(1, 0, "V\tA\n2\t4\n3\t9\n");
    expect(pasted.written()).toBe("0 0, 2 4, 3 9");
    expect(ParamGrid.read("words", "1").pasted(0, 0, "0x1f, 2 3").written()).toBe("0x1f 2 3");
    const square = ParamGrid.read("matrix", "1").added({ ...RULES, rowsAs: "a", columnsAs: "a" });
    expect(square.written()).toBe("1 0; 1 0");
    expect(square.dropped(0, { ...RULES, rowsAs: "a", columnsAs: "a" }).written()).toBe("0");
    expect(
      ParamGrid.read("points", "0 0, 1 2")
        .added({ ...RULES, rising: true })
        .written(),
    ).toBe("0 0, 1 2, 2 2");
  });

  it("puts the rows of a truth table where their inputs say, and marks the missing and the contradicting", () => {
    const empty = ParamGrid.truth("", 2);
    expect(empty.written()).toBe("????");
    const found = empty.pastedTruth(0, 2, "a b y\n1 1 1\n0 0 0\n1 0 1\n1 0 0\n");
    expect(found.written()).toBe("0?!1");
    expect(Saying.faults(found, { truth: "inputs" })).toEqual(["1 0 no output", "2 0 two different outputs"]);
    expect(empty.pastedTruth(1, 2, "1\n1\n").written()).toBe("?11?");
  });

  it("marks each fault at its cell", () => {
    const rising = { rising: true, fromZero: true, least: 2 };
    expect(Saying.faults(ParamGrid.read("points", "-1 0, 1 1, 1 2, 0 0"), rising)).toEqual([
      "0 0 may not be below 0",
      "2 0 the same as the row above: give it a larger one",
      "3 0 below the row above: sort the rows",
    ]);
    expect(Saying.faults(ParamGrid.read("points", "0 x"), rising)).toEqual([
      "- - needs at least 2 rows",
      "0 1 a number",
    ]);
    expect(Saying.faults(ParamGrid.read("matrix", "1 2; 3"), { rowsAs: "a", columnsAs: "b" }, { a: 3, b: 2 })).toEqual([
      "- - 2 rows, and it needs 3",
      "1 - 1 numbers, and it needs 2",
    ]);
    expect(Saying.faults(ParamGrid.read("matrix", "0 2 2; 1 1 0"), { states: true })).toEqual([
      "0 1 there is no such state",
      "0 2 the output is 0 or 1",
    ]);
    const words = { addressBits: "a", wordBits: "d" };
    expect(Saying.faults(ParamGrid.read("words", "3 4 1"), words, { a: 1, d: 2 })).toEqual([
      "- - 3 words, and the address reaches 2",
      "1 0 2 data bits go up to 3",
    ]);
  });

  it("tells the states nothing reaches, and draws a final one as such", () => {
    const grid = ParamGrid.read("matrix", "1 0 0; 1 1 1; 0 1 0");
    expect(grid.remarks({ ...RULES, states: true })).toEqual(["Nothing reaches state 2 from state 0."]);
    expect(Saying.faults(grid, { states: true })).toEqual([]);
    expect(TablePicture.states(grid.rows).nodes.map((node) => node.final)).toEqual([false, true, false]);
  });

  it("draws the curve and the states", () => {
    expect(TablePicture.curve(ParamGrid.read("points", "0 0, 1 1, 2 0").rows)).toBe("8.0,132.0 110.0,8.0 212.0,132.0");
    const { nodes, arrows } = TablePicture.states(ParamGrid.read("matrix", "0 1 0; 0 0 1").rows);
    expect(nodes.map((node) => node.text)).toEqual(["0/0", "1/1"]);
    expect(arrows.map((arrow) => arrow.text)).toEqual(["0", "1", "0,1"]);
  });
});
