/**
 * Tables filled in with a real pointer: cells pasted from a spreadsheet, a row added and its fault at the cell, a file
 * taken into the project, the diagram of a state machine, and the drawing saved.
 */

import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { Bench } from "./Bench";

const bench = new Bench();

/** How long an edit may take to be saved, the core reading what was typed first, on a machine at work. */
const SAVED = { timeout: 20_000 };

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

  /** What is wrong with a cell, once it says so. */
  public static async told(table: string, row: number, column: string, said: string): Promise<void> {
    await expect.poll(() => Hand.cell(table, row, column).getAttribute("title"), SAVED).toContain(said);
  }

  /** Waits for a cell to show `text`: the core reads what was typed before the grid holds it. */
  public static async shows(table: string, row: number, column: string, text: string): Promise<void> {
    await expect.poll(() => Hand.cell(table, row, column).inputValue(), SAVED).toBe(text);
  }

  /** The milliseconds from a cell being left with `text` to the grid showing it, timed in the page. */
  public static async timed(table: string, row: number, column: string, text: string): Promise<number> {
    const cell = Hand.cell(table, row, column);
    await cell.fill(text);
    return cell.evaluate(async (input: HTMLInputElement, typed) => {
      const began = performance.now();
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
      while (input.value !== typed || document.activeElement === input) {
        await new Promise((next) => setTimeout(next, 1));
      }
      await new Promise((painted) => requestAnimationFrame(painted));
      return performance.now() - began;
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
    await Hand.told("Points", 4, "Time (s)", "the same as the row above");
    await bench.enter(Hand.cell("Points", 4, "Time (s)"), "3m");
    // A decimal comma typed is a decimal comma; two values that may be four are refused and nothing changes.
    await bench.enter(Hand.cell("Points", 4, "Value"), "2,5");
    await Hand.shows("Points", 4, "Value", "2.5");
    // Two cells typed one after the other, the first not yet read, keep both.
    await bench.enter(Hand.cell("Points", 1, "Value"), "7");
    await bench.enter(Hand.cell("Points", 2, "Value"), "8");
    await Hand.shows("Points", 2, "Value", "8");
    expect((await Hand.params("from-table"))["points"]).toBe("0 7, 1m 8, 2m 2, 3m 2.5");
    await Hand.paste("Points", 1, "Time (s)", "0\t1\n1m\t3");
    await Hand.shows("Points", 2, "Value", "3");
    // A save asked for with a cell still open takes it in, every time.
    for (let time = 100; time < 120; time += 1) {
      await Hand.cell("Points", 1, "Value").fill(String(time));
      expect((await Hand.params("from-table"))["points"]).toBe(`0 ${String(time)}, 1m 3, 2m 2, 3m 2.5`);
    }
    await bench.enter(Hand.cell("Points", 1, "Value"), "1");
    await Hand.shows("Points", 1, "Value", "1");
    // What is refused stays in its cell, marked, while another thing is in view.
    await bench.enter(Hand.cell("Points", 1, "Time (s)"), "1,5 2,5");
    await Hand.told("Points", 1, "Time (s)", "is no value");
    await bench.click(10, 10);
    await bench.click(0, 0);
    await Hand.shows("Points", 1, "Time (s)", "1,5 2,5");
    await Hand.told("Points", 1, "Time (s)", "is no value");
    await bench.enter(Hand.cell("Points", 1, "Time (s)"), "0");
    await expect.poll(() => Hand.cell("Points", 1, "Time (s)").getAttribute("title"), SAVED).toBeNull();
    // A column that reads two ways changes nothing until one is picked.
    await Hand.paste("Points", 1, "Time (s)", "0,0\n0,001");
    await bench.page.getByRole("button", { name: "`0,0` is 0 and 0" }).waitFor();
    await Hand.shows("Points", 2, "Time (s)", "1m");
    // An undo takes the question with it, as the rows it was for: here the row dropped before it comes back.
    await bench.page.getByRole("button", { name: "Drop row 1 of Points" }).click();
    await Hand.paste("Points", 1, "Time (s)", "0,0\n0,001");
    await bench.page.getByRole("button", { name: "`0,0` is 0.0" }).waitFor();
    await bench.page.getByText("1 problem", { exact: false }).first().waitFor();
    await bench.page.getByRole("button", { name: "Undo" }).click();
    await Hand.shows("Points", 1, "Time (s)", "0");
    expect(await bench.page.locator(".held-entry").count()).toBe(0);
    await Hand.paste("Points", 1, "Time (s)", "0,0\n0,001");
    await bench.page.getByRole("button", { name: "`0,0` is 0.0" }).click();
    await bench.page.getByText("Read as 1 column, comma decimal.").waitFor();
    await Hand.shows("Points", 2, "Time (s)", "0.001");
    expect((await Hand.params("from-table"))["points"]).toBe("0.0 1, 0.001 3, 2m 2, 3m 2.5");
    expect(await bench.page.locator(".table-picture polyline").count()).toBe(1);

    const file = join(bench.folder, "scope.csv");
    writeFileSync(file, "time [ms],level\n0,5\n4,6\n");
    await bench.page.getByLabel("Points from a file").setInputFiles(file);
    await bench.page.locator(".grid-field td", { hasText: "0.004" }).waitFor();
    await bench.page.getByText("Read as 2 columns, comma between.").waitFor();
    expect((await Hand.params("from-table"))["points"]).toMatch(/^file:tables\/scope\.csv#/);
    expect(existsSync(join(bench.folder, "tables", "tables", "scope.csv"))).toBe(true);
    await bench.page.getByRole("button", { name: "Edit here" }).click();
    expect((await Hand.params("from-table"))["points"]).toBe("0 5, 0.004 6");
    // A table of 5000 rows draws those in view, and an edit of it is quick.
    const long = Array.from({ length: 5000 }, (_, row) => `${String(row)}\t${String(row % 7)}`).join("\n");
    await Hand.paste("Points", 1, "Time (s)", long);
    await Hand.shows("Points", 2, "Time (s)", "1");
    expect((await Hand.params("from-table"))["points"]?.split(",").length).toBe(5000);
    expect(await bench.page.locator(".grid-field tbody input").count()).toBeLessThan(100);
    const took: number[] = [];
    for (const value of ["11", "12", "13", "14", "15"]) {
      took.push(await Hand.timed("Points", 2, "Value", value));
    }
    process.stderr.write(`an edit of 5000 rows: ${took.map((each) => each.toFixed(0)).join(", ")} ms\n`);
    expect(took.sort((one, other) => one - other)[2]).toBeLessThan(100);
    await bench.page.keyboard.press("Escape");

    await bench.place("State machine", 20, 0);
    await bench.click(20, 0);
    await bench.enter(Hand.cell("States", 2, "Next, x=1"), "2");
    await Hand.told("States", 2, "Next, x=1", "there is no such state");
    // State 1 going only to itself is a final state.
    await bench.enter(Hand.cell("States", 2, "Next, x=1"), "1");
    await expect.poll(() => bench.page.getByLabel("final state").count(), SAVED).toBe(1);
    await bench.enter(Hand.cell("States", 2, "Next, x=1"), "0");
    await Hand.shows("States", 2, "Next, x=1", "0");
    expect((await Hand.params("state-machine"))["table"]).toBe("0 1 0; 1 0 1");
    expect(await bench.page.getByRole("img", { name: "Diagram of the states" }).locator("circle").count()).toBe(2);
    // A paste that a truth table refuses, as of three inputs into one of two, writes nothing: not into the grid nor the
    // drawing, and Forget leaves both as they were before it.
    await bench.place("Truth table", 40, 0);
    await bench.click(40, 0);
    await bench.enter(Hand.cell("Output of each row", 1, "y"), "1");
    await expect.poll(async () => (await Hand.params("truth-table"))["outputs"], SAVED).toBe("1001");
    const three = Array.from({ length: 8 }, (_, place) =>
      [...Array.from(place.toString(2).padStart(3, "0")), "0"].join("\t"),
    );
    await Hand.paste("Output of each row", 1, "y", three.join("\n"));
    await bench.page.getByText("pasted row 1 has 4 columns", { exact: false }).first().waitFor();
    const cells = async () => {
      const each = [1, 2, 3, 4].map((row) => Hand.cell("Output of each row", row, "y").inputValue());
      return (await Promise.all(each)).join("");
    };
    // While the refusal stands the drawing counts as not saved: the grid is what is read, and the drawing after Forget.
    expect(await cells()).toBe("1001");
    await bench.page.getByRole("button", { name: "Forget" }).click();
    await bench.click(40, 0);
    expect([await cells(), (await Hand.params("truth-table"))["outputs"]]).toEqual(["1001", "1001"]);
    await bench.page.screenshot({ path: process.env["SHOTS"] ?? join(bench.folder, "tables.png") });
  });
});
