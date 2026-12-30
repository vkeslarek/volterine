//! A curve measured and computed with a real pointer and keys, and a plot taken out to files that are read back.

import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { Json } from "../../src/model/Json";
import type { Locator } from "playwright-core";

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

  public static async over(across: number, steps = 1): Promise<void> {
    const box = await bench.results.getByRole("application", { name: "Plot" }).boundingBox();
    const down = (box?.y ?? 0) + (box?.height ?? 0) / 2;
    await bench.page.mouse.move((box?.x ?? 0) + across * (box?.width ?? 0), down, { steps });
  }

  /** The export menu, opened where it is shut. */
  public static async exports(): Promise<Locator> {
    const menu = bench.results.getByRole("menu", { name: "Export" });
    if (!(await menu.isVisible())) {
      await bench.results.getByRole("button", { name: "Export" }).click();
    }
    return menu;
  }

  /** Presses an entry of the export menu and gives the file that comes. */
  public static async take(button: string): Promise<Buffer> {
    const coming = bench.page.waitForEvent("download");
    await (await Area.exports()).getByRole("menuitem", { name: button }).click();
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
    // A cursor dragged over an answer that is slow to come asks once, and then for where it was left.
    const asked: Json[] = [];
    let free: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      free = resolve;
    });
    await bench.page.route("**/call", async (route) => {
      const text = route.request().postData() ?? "";
      if (text.includes('"measurement"')) {
        asked.push(new Json(JSON.parse(text)).field("arguments"));
        await held;
      }
      await route.continue();
    });
    // The curves under it are not drawn again for that.
    const drawing = bench.results.locator("canvas[data-curves]");
    await drawing.evaluate((canvas: HTMLElement) => {
      new MutationObserver(() => {
        canvas.dataset["drawn"] = "again";
      }).observe(canvas, { attributeFilter: ["data-span"] });
    });
    await Area.over(0.85);
    await bench.page.mouse.down();
    for (let move = 1; move <= 10; move += 1) {
      await Area.over(0.85 - 0.01 * move);
    }
    await bench.page.mouse.up();
    expect(asked).toHaveLength(1);
    expect(await drawing.getAttribute("data-drawn")).toBeNull();
    free();
    await expect.poll(() => asked.length).toBe(2);
    // From A at 0.7 of the plot to B, which stood at 0.84 of it as the first was asked and was left at 0.75.
    const widths = asked.map((each) => each.field("to").number() - each.field("from").number());
    expect((widths[1] ?? 0) / (widths[0] ?? 0)).toBeCloseTo(5 / 14, 1);
    await bench.page.unrouteAll({ behavior: "wait" });
    // A view moved along is drawn once a move, from one window asked wide enough to hold it, and once it
    // rests from its own, whose columns of pixels are those of the screen.
    await bench.page.mouse.wheel(0, -400);
    await expect.poll(() => drawing.getAttribute("data-span")).not.toMatch(/^0 /);
    await bench.page.waitForTimeout(300);
    const windows: Json[] = [];
    bench.page.on("request", (request) => {
      const text = request.postData() ?? "";
      if (text.includes('"name":"window"')) {
        windows.push(new Json(JSON.parse(text)));
      }
    });
    await drawing.evaluate((canvas: HTMLElement) => {
      let times = 0;
      new MutationObserver((records) => {
        times += records.length;
        canvas.dataset["times"] = String(times);
      }).observe(canvas, { attributeFilter: ["data-span"] });
    });
    await bench.page.keyboard.down("Control");
    await bench.page.mouse.down();
    await Area.over(0.62, 8);
    await bench.page.mouse.up();
    await bench.page.keyboard.up("Control");
    await expect.poll(() => windows.length).toBe(2);
    await bench.page.waitForTimeout(300);
    const [wide, own] = windows.map((asked) => {
      const { from, to, pixels } = asked.field("arguments").record((field) => field.value());
      return { from: Number(from), to: Number(to), pixels: Number(pixels) };
    });
    expect(windows).toHaveLength(2);
    expect(wide?.pixels).toBe(3 * (own?.pixels ?? 0));
    expect((wide?.to ?? 0) - (wide?.from ?? 0)).toBeCloseTo(3 * ((own?.to ?? 0) - (own?.from ?? 0)), 9);
    // Eight moves, and once more as each window comes.
    expect(Number(await drawing.getAttribute("data-times"))).toBeLessThanOrEqual(10);
  });

  it("export and read the file back", async () => {
    await bench.open("dark");
    await Area.ran("exported");
    await bench.results.getByRole("button", { name: "Expression" }).click();
    const field = bench.results.getByRole("textbox", { name: "Expression" });
    await field.fill("probe1 * 2");
    await field.press("Enter");
    await expect.poll(() => Area.legend()).toHaveLength(2);
    const [head = "", ...rows] = (await Area.take("All numbers (CSV)")).toString().trimEnd().split("\n");
    expect(head).toBe("time [s],probe1 [V],probe1 * 2 [V]");
    expect(await bench.results.locator(".results-about").innerText()).toContain(String(rows.length));
    const cells = rows.map((row) => row.split(",").map(Number));
    expect(cells.every(([, one = NaN, two = NaN]) => two === 2 * one)).toBe(true);
    expect(rows.join("\n")).not.toContain("e0");
    const viewed = bench.page.waitForEvent("download");
    await (await Area.exports()).getByRole("menuitem", { name: "Numbers in view (CSV)" }).click();
    expect((await viewed).suggestedFilename()).toBe("transient-view.csv");
    const light = (await Area.take("Drawing (SVG)")).toString();
    expect(light).toContain('fill="rgb(251, 251, 247)"');
    expect(light).toContain(">probe1 * 2</text>");
    // The words of the menu stay inside it, and it inside the window.
    const menu = await Area.exports();
    expect(await menu.evaluate((each) => each.scrollWidth - each.clientWidth)).toBe(0);
    await (await Area.exports()).getByRole("menuitemcheckbox", { name: "Light colours" }).click();
    expect((await Area.take("Drawing (SVG)")).toString()).toContain('fill="rgb(43, 42, 38)"');
    const picture = await Area.take("Picture (PNG)");
    expect(picture.subarray(1, 4).toString()).toBe("PNG");
    expect(picture.readUInt32BE(16)).toBeGreaterThan(1000);
  });
});
