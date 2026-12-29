//! A curve measured and computed with a real pointer and keys, and a plot taken out to files that are read back.

import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { Bench } from "./Bench";

const bench = new Bench();

/** What these tests do on the results. */
class Area {
  /** A low-pass driven by a pulse, its output probed, run over time. */
  public static async ran(name: string): Promise<void> {
    await bench.newProject(name);
    await bench.lowPass("Pulse voltage");
    await bench.page.keyboard.press("p");
    await bench.click(13, 0);
    expect(await bench.run("Transient")).toContain("Done");
    await bench.results.locator(".legend li").first().waitFor();
  }

  public static legend(): Promise<string[]> {
    return bench.results.locator(".legend li span:not(.swatch)").allInnerTexts();
  }

  /** The value written for the measurement `text`. */
  public static value(text: string): Promise<string> {
    const row = bench.results.locator(".measures li").filter({ has: bench.page.getByTitle(text, { exact: true }) });
    return row.locator("strong, em").innerText();
  }

  public static async over(across: number): Promise<void> {
    const box = await bench.results.getByRole("application", { name: "Plot" }).boundingBox();
    await bench.page.mouse.move((box?.x ?? 0) + across * (box?.width ?? 0), (box?.y ?? 0) + (box?.height ?? 0) / 2);
  }

  /** Presses the button of the export menu and gives the file that comes. */
  public static async take(button: string): Promise<Buffer> {
    const coming = bench.page.waitForEvent("download");
    await bench.results.getByRole("button", { name: button }).click();
    return readFileSync(await (await coming).path());
  }
}

describe("measuring and taking out", () => {
  beforeAll(async () => {
    await bench.start();
  });
  afterAll(async () => {
    await bench.stop();
  });
  afterEach(async (context) => {
    if (context.task.result?.state === "fail") {
      await bench.page.screenshot({ path: join(tmpdir(), "volterine-fail-measure.png") });
    }
  });

  it("measure on a curve", async () => {
    await bench.open();
    await Area.ran("measured");
    await bench.results.getByRole("button", { name: "Measure", exact: true }).click();
    const list = bench.results.getByRole("combobox", { name: "Add a measurement" });
    await list.selectOption("0 rise_time");
    // 1 kΩ and 1 µF against a pulse of 5 V high for half a millisecond: 1.97 V at its end, 10 % of it at 40 µs and
    // 90 % at 438 µs.
    await expect.poll(() => Area.value("rise_time(probe1)")).toMatch(/^39\d(\.\d+)? µs$/);
    await bench.results.getByRole("button", { name: "Expression" }).click();
    const field = bench.results.getByRole("textbox", { name: "Expression" });
    await field.fill("probe1 * imput");
    await field.press("Enter");
    const fault = bench.results.getByRole("alert");
    expect(await fault.locator("mark").innerText()).toBe("imput");
    expect(await field.inputValue()).toBe("probe1 * imput");
    await field.fill("probe1 * 2");
    await field.press("Enter");
    await expect.poll(() => Area.legend()).toEqual(["probe1", "probe1 * 2"]);
    // The field takes what is typed at once, and Esc closes it.
    const typed = bench.results.getByRole("textbox", { name: "Measurement" });
    await list.selectOption("formula");
    await typed.waitFor();
    await bench.page.keyboard.press("Escape");
    await expect.poll(() => typed.count()).toBe(0);
    await list.selectOption("formula");
    await typed.waitFor();
    await bench.page.keyboard.type("maximum(probe1 * 2)");
    await bench.page.keyboard.press("Enter");
    await expect.poll(() => Area.value("maximum(probe1 * 2)")).toMatch(/^3\.9\d* V$/);
    // Between two cursors on the falling side there is no rise, and the panel says so in place of a number.
    await Area.over(0.7);
    await bench.page.keyboard.press("a");
    await Area.over(0.85);
    await bench.page.keyboard.press("b");
    await bench.results.getByRole("button", { name: "Between the cursors: rise_time(probe1)" }).click();
    await expect.poll(() => Area.value("rise_time(probe1)")).not.toContain("µs");
  });

  it("export and read the file back", async () => {
    await bench.open("dark");
    await Area.ran("exported");
    await bench.results.getByRole("button", { name: "Expression" }).click();
    const field = bench.results.getByRole("textbox", { name: "Expression" });
    await field.fill("probe1 * 2");
    await field.press("Enter");
    await expect.poll(() => Area.legend()).toHaveLength(2);
    await bench.results.getByRole("button", { name: "Export" }).click();
    const [head = "", ...rows] = (await Area.take("All numbers (CSV)")).toString().trimEnd().split("\n");
    expect(head).toBe("time [s],probe1 [V],probe1 * 2 [V]");
    expect(await bench.results.locator(".results-about").innerText()).toContain(String(rows.length));
    const cells = rows.map((row) => row.split(",").map(Number));
    expect(cells.every(([, one = NaN, two = NaN]) => two === 2 * one)).toBe(true);
    expect(rows.join("\n")).not.toContain("e0");
    const viewed = bench.page.waitForEvent("download");
    await bench.results.getByRole("button", { name: "Numbers in view (CSV)" }).click();
    expect((await viewed).suggestedFilename()).toBe("transient-view.csv");
    const light = (await Area.take("Drawing (SVG)")).toString();
    expect(light).toContain('fill="rgb(251, 251, 247)"');
    expect(light).toContain(">probe1 * 2</text>");
    // The words of the menu stay inside it, and it inside the window.
    const menu = bench.results.getByRole("group", { name: "Export" });
    expect(await menu.evaluate((each) => each.scrollWidth - each.clientWidth)).toBe(0);
    await bench.results.getByRole("checkbox", { name: "Light colours" }).uncheck();
    expect((await Area.take("Drawing (SVG)")).toString()).toContain('fill="rgb(43, 42, 38)"');
    const picture = await Area.take("Picture (PNG)");
    expect(picture.subarray(1, 4).toString()).toBe("PNG");
    expect(picture.readUInt32BE(16)).toBeGreaterThan(1000);
  });
});
