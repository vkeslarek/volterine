/** The grid of a table: its text, the paste from a spreadsheet, the rows, the faults at their cells and its pictures. */

import { describe, expect, it } from "vitest";

import type { GridRules } from "../../src/model/Catalog";
import { ParamGrid, type GridContext } from "../../src/model/ParamGrid";
import { Box, TablePicture } from "../../src/model/TablePicture";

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
    expect(
      ParamGrid.read("points", "0 0, 1 1")
        .pasted(1, 1, [["2k"]])
        .written(),
    ).toBe("0 0, 1 2k");
  });

  it("takes the cells pasted from a spreadsheet, and grows", () => {
    const pasted = ParamGrid.read("points", "0 0, 1 1").pasted(1, 0, [
      ["2", "4"],
      ["3", "9"],
    ]);
    expect(pasted.written()).toBe("0 0, 2 4, 3 9");
    expect(
      ParamGrid.read("words", "1")
        .pasted(0, 0, [["0x1f"], ["2"], ["3"]])
        .written(),
    ).toBe("0x1f 2 3");
    // An empty cell stays in its place, marked.
    const holed = ParamGrid.read("points", "0 0").pasted(0, 0, [["1", ""]]);
    expect(holed.written()).toBe("1 ?");
    expect(Saying.faults(holed, {})).toEqual(["0 1 empty"]);
    // One number with a decimal comma is left to the field; anything that may be more is read first.
    expect(["2,5", "1,5k", "1,2,3", "1, 5", "1 2", "1;2"].map((text) => ParamGrid.isBlock(text))).toEqual([
      false,
      false,
      true,
      true,
      true,
      true,
    ]);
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
    const found = empty.pastedTruth(0, 2, [
      ["1", "1", "1"],
      ["0", "0", "0"],
      ["1", "0", "1"],
      ["1", "0", "0"],
    ]);
    expect(found.written()).toBe("0?!1");
    expect(Saying.faults(found, { truth: "inputs" })).toEqual(["1 0 no output", "2 0 two different outputs"]);
    expect(empty.pastedTruth(1, 2, [["1"], ["1"]]).written()).toBe("?11?");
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
    const peak = ParamGrid.read("points", "0 0, 1 1, 2 0").rows;
    expect(TablePicture.curve(peak, "Linear")).toBe("8.0,132.0 110.0,8.0 212.0,132.0");
    expect(TablePicture.curve(peak, "Hold")).toBe("8.0,132.0 110.0,132.0 110.0,8.0 212.0,8.0 212.0,132.0");
    expect(TablePicture.curve(peak, "Nearest")?.split(" ").slice(0, 3)).toEqual([
      "8.0,132.0",
      "59.0,132.0",
      "59.0,8.0",
    ]);
    // Smooth at a jump between two long lines stays within the points, and bends between them.
    const jump = ParamGrid.read("points", "0 0, 1 1, 1.001 -1, 3 0").rows;
    const heights = (TablePicture.curve(jump, "Smooth") ?? "").split(" ").map((point) => Number(point.split(",")[1]));
    expect([Math.min(...heights), Math.max(...heights)]).toEqual([8, 132]);
    expect(heights.length).toBeGreaterThan(100);
    const { nodes, arrows } = TablePicture.states(ParamGrid.read("matrix", "0 1 0; 0 0 1").rows);
    expect(nodes.map((node) => node.text)).toEqual(["0/0", "1/1"]);
    expect(arrows.map((arrow) => arrow.text)).toEqual(["0", "1", "0,1"]);
    // No two levels and no two states lie on one another, at four states or at twenty.
    const twenty = Array.from({ length: 20 }, (_, state) => [String((state + 1) % 20), String((state * 7) % 20), "0"]);
    for (const rows of [ParamGrid.read("matrix", "0 1 0; 2 0 0; 3 3 1; 0 2 0").rows, twenty]) {
      const diagram = TablePicture.states(rows);
      const boxes = [
        ...diagram.nodes.map((node) => new Box(node.at, 22, 22)),
        ...diagram.arrows.map((arrow) => new Box([arrow.at[0], arrow.at[1] - 3], 5 * arrow.text.length, 8)),
      ];
      expect(boxes.filter((box, one) => boxes.slice(one + 1).some((other) => box.meets(other)))).toEqual([]);
      expect(diagram.arrows.length).toBeGreaterThan(rows.length);
      expect(boxes.every((box) => box.middle[0] < diagram.width && box.middle[1] < diagram.height)).toBe(true);
    }
  });
});
