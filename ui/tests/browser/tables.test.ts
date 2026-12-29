/**
 * Tables filled in with a real pointer: cells pasted from a spreadsheet, a row added and its fault at the cell, a file
 * taken into the project, the diagram of a state machine, and the drawing saved.
 */

import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { Bench } from "./Bench";

const bench = new Bench();

/** What the journey does in the window. */
class Hand {
  public static cell(table: string, row: number, column: string): ReturnType<Bench["field"]> {
    return bench.field(`${table}, row ${String(row)}, ${column}`);
  }

  /** Pastes `text` into a field, as from the clipboard. */
  public static async paste(table: string, row: number, column: string, text: string): Promise<void> {
    await Hand.cell(table, row, column).evaluate((input, copied) => {
      const data = new DataTransfer();
      data.setData("text/plain", copied);
      input.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    }, text);
  }

  public static async params(part: string): Promise<Record<string, string>> {
    const design = await bench.saved("tables");
    return design.components.find((each) => each.part === part)?.params ?? {};
  }
}

beforeAll(async () => {
  await bench.start();
  await bench.open("light", 1440, 860);
  await bench.newProject("tables");
});

afterAll(async () => {
  await bench.stop();
});

describe("tables", () => {
  it("are filled in by paste, by row and from a file", async () => {
    await bench.place("From table", 0, 0);
    await bench.click(0, 0);
    await Hand.paste("Points", 1, "Time (s)", "0\t1\n1m\t3\n2m\t2\n");
    await bench.page.getByRole("button", { name: "Row", exact: true }).click();
    await bench.enter(Hand.cell("Points", 4, "Time (s)"), "2m");
    expect(await Hand.cell("Points", 4, "Time (s)").getAttribute("title")).toContain("the same as the row above");
    await bench.enter(Hand.cell("Points", 4, "Time (s)"), "3m");
    expect((await Hand.params("from-table"))["points"]).toBe("0 1, 1m 3, 2m 2, 3m 2");
    expect(await bench.page.locator(".table-picture polyline").count()).toBe(1);

    const file = join(bench.folder, "scope.csv");
    writeFileSync(file, "time [ms],level\n0,5\n4,6\n");
    await bench.page.getByLabel("Points from a file").setInputFiles(file);
    await bench.page.locator(".grid-field td", { hasText: "0.004" }).waitFor();
    expect((await Hand.params("from-table"))["points"]).toMatch(/^file:tables\/scope\.csv#/);
    expect(existsSync(join(bench.folder, "tables", "tables", "scope.csv"))).toBe(true);
    await bench.page.getByRole("button", { name: "Edit here" }).click();
    expect((await Hand.params("from-table"))["points"]).toBe("0 5, 0.004 6");
    await bench.page.keyboard.press("Escape");

    await bench.place("State machine", 20, 0);
    await bench.click(20, 0);
    await bench.enter(Hand.cell("States", 2, "Next, x=1"), "2");
    expect(await Hand.cell("States", 2, "Next, x=1").getAttribute("title")).toBe("there is no such state");
    // State 1 going only to itself is a final state.
    await bench.enter(Hand.cell("States", 2, "Next, x=1"), "1");
    expect(await bench.page.getByLabel("final state").count()).toBe(1);
    await bench.enter(Hand.cell("States", 2, "Next, x=1"), "0");
    expect(await bench.page.getByRole("img", { name: "Diagram of the states" }).locator("circle").count()).toBe(2);
    expect((await Hand.params("state-machine"))["table"]).toBe("0 1 0; 1 0 1");
    await bench.page.screenshot({ path: process.env["SHOTS"] ?? join(bench.folder, "tables.png") });
  });
});
