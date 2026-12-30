//! The results area with a real pointer and keys: curves, probes and nets, cursors, table, full window, marks of age,
//! a run cancelled half way, and a project reopened.

import { join } from "node:path";
import { tmpdir } from "node:os";

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { Bench } from "./Bench";

const bench = new Bench();
const LONG = { timeout: 60_000 };

/** What these tests do on the results. */
class Area {
  public static legend(): Promise<string[]> {
    return bench.results.locator(".legend li span:not(.swatch)").allInnerTexts();
  }

  /** A point of the plot, as shares of its drawing. */
  public static async point(across: number, down: number): Promise<[number, number]> {
    const box = await bench.results.getByRole("application", { name: "Plot" }).boundingBox();
    return [(box?.x ?? 0) + across * (box?.width ?? 0), (box?.y ?? 0) + down * (box?.height ?? 0)];
  }

  public static async over(across: number, down: number): Promise<void> {
    await bench.page.mouse.move(...(await Area.point(across, down)));
  }

  /** The low-pass with a probe on its output, run over time. */
  public static async ran(name: string): Promise<void> {
    await bench.newProject(name);
    await bench.lowPass();
    await bench.page.keyboard.press("p");
    await bench.click(13, 0);
    expect(await bench.run("Transient")).toContain("Done");
    await bench.results.locator(".legend li").first().waitFor();
  }
}

describe("the results area", () => {
  beforeAll(async () => {
    await bench.start();
  });
  afterAll(async () => {
    await bench.stop();
  });
  afterEach(async (context) => {
    if (context.task.result?.state === "fail") {
      const name = context.task.name.slice(0, 30).replaceAll(" ", "-");
      await bench.page.screenshot({ path: join(tmpdir(), `volterine-fail-${name}.png`) });
    }
  });
  beforeEach(async () => {
    await bench.open();
  });

  it("opens under the sheet with the probe's curve, and another probe gives its curve at once", async () => {
    await Area.ran("probes");
    expect(await bench.page.getByRole("dialog").count()).toBe(0);
    expect(await Area.legend()).toEqual(["probe1"]);
    const sheet = await bench.page.locator("svg.canvas").boundingBox();
    const area = await bench.results.boundingBox();
    expect(area?.y ?? 0).toBeGreaterThanOrEqual((sheet?.y ?? 0) + (sheet?.height ?? 0));
    expect(area?.width).toBe(1360);
    await bench.page.keyboard.press("p");
    await bench.click(0, 3);
    await bench.page.keyboard.press("Escape");
    await expect.poll(() => Area.legend()).toHaveLength(2);
    await bench.results.getByRole("button", { name: /Remove probe1/ }).click();
    expect(await Area.legend()).toHaveLength(1);
    // The list at the left gives a signal's curve and takes it away.
    const listed = bench.results.locator(".signals").getByRole("button", { name: /probe1/ });
    await listed.click();
    expect(await Area.legend()).toHaveLength(2);
    await listed.click();
    expect(await Area.legend()).toHaveLength(1);
  });

  it("takes and drops a net's curve at Ctrl+click, and Ctrl with a drag still pans", async () => {
    await Area.ran("nets");
    await bench.page.keyboard.down("Control");
    await bench.click(3, 0);
    await expect.poll(() => Area.legend()).toHaveLength(2);
    await bench.click(3, 0);
    await expect.poll(() => Area.legend()).toHaveLength(1);
    const before = await bench.page.locator('.symbol.placed[data-name="R1"]').boundingBox();
    // Three grid steps of the sheet as it is fitted.
    const [[start], [end]] = [await bench.at(20, 10), await bench.at(23, 10)];
    await bench.drag([20, 10], [23, 10]);
    await bench.page.keyboard.up("Control");
    const after = await bench.page.locator('.symbol.placed[data-name="R1"]').boundingBox();
    expect((after?.x ?? 0) - (before?.x ?? 0)).toBeCloseTo(end - start, 0);
    expect(await Area.legend()).toHaveLength(1);
  });

  it("gives and takes a net's curve with Plot, in Properties and in the menu of the right button", async () => {
    await Area.ran("button");
    await bench.click(3, 0);
    await bench.page.getByRole("button", { name: "Plot", exact: true }).click();
    await expect.poll(() => Area.legend()).toHaveLength(2);
    await bench.page.mouse.click(...(await bench.at(3, 0)), { button: "right" });
    await bench.page.getByRole("menuitem", { name: /^Plot/ }).click();
    await expect.poll(() => Area.legend()).toHaveLength(1);
  });

  it("takes the whole window with F4, gives it back, closes and opens", async () => {
    await Area.ran("full");
    const small = await bench.results.boundingBox();
    await bench.page.keyboard.press("F4");
    expect((await bench.results.boundingBox())?.height).toBeGreaterThan(700);
    await bench.page.keyboard.press("Escape");
    expect((await bench.results.boundingBox())?.height).toBe(small?.height);
    await bench.page.keyboard.press("Shift+F4");
    expect(await bench.results.count()).toBe(0);
    await bench.page.getByRole("button", { name: "Results", exact: true }).click();
    expect(await bench.results.count()).toBe(1);
    const divider = bench.page.getByRole("separator", { name: "Resize the results" });
    const at = await divider.boundingBox();
    await bench.page.mouse.move((at?.x ?? 0) + 400, (at?.y ?? 0) + 3);
    await bench.page.mouse.down();
    await bench.page.mouse.move((at?.x ?? 0) + 400, (at?.y ?? 0) - 97);
    await bench.page.mouse.up();
    expect((await bench.results.boundingBox())?.height).toBeCloseTo((small?.height ?? 0) + 100, -1);
  });

  it("reads two cursors, marks a place, zooms at the wheel and a box, and fits with F", async () => {
    await Area.ran("cursors");
    await Area.over(0.9, 0.4);
    await bench.page.keyboard.press("a");
    const readout = bench.results.locator(".readout");
    // The first cursor opens the readings under the hand: with the hand at rest the next key marks the same place.
    await readout.locator("table").waitFor();
    // With one cursor down there is no column for the other.
    expect(await readout.locator("thead th").count()).toBe(2);
    await bench.page.keyboard.press("m");
    await readout.locator(".marker-row").waitFor();
    const first = /A ([\d.]+ µs)/.exec(await readout.innerText())?.[1];
    expect(await readout.locator(".marker-row").innerText()).toContain(first);
    await Area.over(0.25, 0.4);
    await bench.page.keyboard.press("a");
    await Area.over(0.75, 0.4);
    await bench.page.keyboard.press("b");
    await expect.poll(() => readout.innerText()).toContain("1/Δx");
    expect(await readout.innerText()).toMatch(/Δx\s+[\d.]+ µs/);
    await bench.page.keyboard.press("m");
    await expect.poll(() => readout.getByRole("textbox", { name: "Name of M2" }).count()).toBe(1);
    await bench.page.screenshot({ path: join(tmpdir(), "volterine-cursors.png") });
    const lines = () => bench.results.locator('[data-mark="A"] line').getAttribute("x1");
    const before = Number(await lines());
    await Area.over(0.5, 0.5);
    await bench.page.mouse.wheel(0, -120);
    await expect.poll(async () => Number(await lines())).toBeLessThan(before);
    await bench.page.keyboard.press("f");
    await expect.poll(async () => Number(await lines())).toBeCloseTo(before, 0);
    // The tool in hand says what a click and a drag do: a cursor put down by one is read, and a box is zoomed to.
    await bench.results.getByRole("button", { name: "Cursor A" }).click();
    await bench.page.mouse.click(...(await Area.point(0.1, 0.4)));
    await expect.poll(async () => Number(await lines())).toBeLessThan(before);
    await expect.poll(() => readout.innerText()).toMatch(/A [\d.]+ µs/);
    expect(await bench.results.getByRole("button", { name: "Move", exact: true }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    await bench.results.getByRole("combobox", { name: "Add a measurement" }).selectOption("0 mean");
    await expect.poll(() => bench.results.locator(".measures li").innerText()).toMatch(/Mean probe1\s+[\d.]+ \S?V/);
    await bench.results.getByRole("button", { name: "Zoom to a box" }).click();
    await bench.page.mouse.move(...(await Area.point(0.2, 0.2)));
    await bench.page.mouse.down();
    await bench.page.mouse.move(...(await Area.point(0.4, 0.7)));
    await bench.page.mouse.up();
    await expect.poll(async () => bench.results.locator('[data-mark="B"]').count()).toBe(0);
    await expect
      .poll(() => bench.results.getByRole("button", { name: "Move", exact: true }).getAttribute("aria-pressed"))
      .toBe("true");
    await bench.page.keyboard.press("f");
    await expect.poll(async () => bench.results.locator('[data-mark="B"]').count()).toBe(1);
  });

  it("types an axis at a double click and refuses a logarithm of zero", async () => {
    await Area.ran("axis");
    const plot = await bench.results.getByRole("application", { name: "Plot" }).boundingBox();
    await bench.page.mouse.dblclick((plot?.x ?? 0) + 30, (plot?.y ?? 0) + (plot?.height ?? 0) / 2);
    const form = bench.page.getByRole("form", { name: "Axis range" });
    await form.getByLabel("From").fill("-1");
    await form.getByLabel("To").fill("10");
    await form.getByLabel("Logarithmic").check();
    await form.getByRole("button", { name: "Set" }).click();
    expect(await form.getByRole("alert").innerText()).toContain("logarithm");
    await form.getByLabel("Logarithmic").uncheck();
    await form.getByRole("button", { name: "Set" }).click();
    expect(await form.count()).toBe(0);
  });

  it("lists every row in a table and copies the chosen ones", async () => {
    await Area.ran("table");
    await bench.page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await bench.results.getByRole("button", { name: "Table" }).click();
    const rows = bench.results.locator(".table-view tbody tr");
    await rows.first().click();
    await rows.nth(2).click({ modifiers: ["Shift"] });
    await bench.page.keyboard.press("Control+c");
    await expect.poll(() => bench.page.locator(".status").innerText()).toContain("Copied 3 rows");
    const copied = await bench.page.evaluate(() => navigator.clipboard.readText());
    expect(copied.split("\n")).toHaveLength(4);
    expect(copied.split("\n")[0]).toBe("time (s)\tprobe1 (V)");
    await bench.results.locator(".table-view").evaluate((view) => {
      view.scrollTop = view.scrollHeight;
    });
    await expect.poll(() => rows.last().innerText()).toContain("1 ms");
  });

  it("runs again with Ctrl+Enter, marks a result older than the drawing and unmarks it at Undo", async () => {
    await Area.ran("stale");
    await bench.click(8, 0);
    await bench.enter(bench.field("Resistance (Ω)"), "10k");
    // Under the sheet the curves have most of the area: its height less the margins of their frame.
    const area = await bench.results.boundingBox();
    const drawn = await bench.results.locator(".plot-area").boundingBox();
    expect(((drawn?.height ?? 0) - 32) / (area?.height ?? 1)).toBeGreaterThanOrEqual(0.6);
    const mark = bench.results.locator(".result-notes.stale");
    await mark.waitFor();
    expect(await mark.innerText()).toContain("before the last change");
    await bench.page.keyboard.press("Control+z");
    await mark.waitFor({ state: "detached" });
    await bench.page.keyboard.press("Control+y");
    await mark.waitFor();
    await bench.page.keyboard.press("Control+Enter");
    expect(await bench.page.getByRole("dialog").count()).toBe(0);
    await mark.waitFor({ state: "detached" });
    expect(await Area.legend()).toEqual(["probe1"]);
  });

  it("stops a run half way and keeps what came", async () => {
    await bench.newProject("long");
    await bench.lowPass("Sine voltage");
    await bench.page.keyboard.press("p");
    await bench.click(13, 0);
    await bench.page.keyboard.press("F5");
    await bench.page.getByRole("radio", { name: "Transient" }).click();
    await bench.enter(bench.page.getByRole("dialog").getByLabel("Stop time (s)"), "1000");
    // The simulator's own step: the app's, from the sine, is refused over so long a time.
    await bench.more();
    await bench.enter(bench.page.getByRole("dialog").getByLabel("Largest step (s)"), "10");
    await bench.page.getByRole("dialog").getByRole("button", { name: "Run", exact: true }).click();
    // Curves show while it runs.
    await bench.results.locator(".legend li").first().waitFor({ timeout: 200_000 });
    await expect.poll(() => bench.results.locator(".results-about").innerText()).toMatch(/[1-9]\d* points/);
    await bench.results.getByRole("button", { name: "Stop", exact: true }).click();
    await expect.poll(() => bench.results.innerText()).toContain("what came is kept");
    expect(await bench.results.locator(".results-about").innerText()).toContain("points");
    await bench.page.screenshot({ path: join(tmpdir(), "volterine-cancelled.png") });
  });

  it("has its results again when reopened, and a project without any opens as before", async () => {
    await Area.ran("kept");
    await bench.saved("kept");
    await bench.open();
    await bench.page.getByRole("button", { name: "Open", exact: true }).click();
    await bench.page.getByRole("textbox", { name: "Folder" }).fill(`${bench.folder}/kept`);
    await bench.page.getByRole("dialog").getByRole("button", { name: "Open", exact: true }).click();
    await bench.results.locator(".legend li").first().waitFor();
    expect(await Area.legend()).toEqual(["probe1"]);
    expect(await bench.results.locator(".result-notes.stale").count()).toBe(0);
    await bench.newProject("never_run");
    expect(await bench.results.count()).toBe(0);
    expect(await bench.page.getByRole("button", { name: "Results", exact: true }).count()).toBe(0);
  });

  it("fits the smallest window, light and dark, and draws a Bode plot in two panes", async () => {
    for (const scheme of ["light", "dark"] as const) {
      await bench.open(scheme);
      await bench.newProject(`small_${scheme}`);
      await bench.lowPass();
      await bench.click(0, 6);
      await bench.enter(bench.field("AC magnitude (V)"), "1");
      await bench.page.keyboard.press("p");
      await bench.click(13, 0);
      expect(await bench.run("AC")).toContain("Done");
      await bench.page.setViewportSize({ width: 960, height: 600 });
      await bench.results.locator(".legend li").first().waitFor();
      const sheet = await bench.page.locator("svg.canvas").boundingBox();
      const plot = await bench.results.getByRole("application", { name: "Plot" }).boundingBox();
      expect(sheet?.height).toBeGreaterThan(100);
      expect(plot?.height).toBeGreaterThan(100);
      expect((plot?.y ?? 0) + (plot?.height ?? 0)).toBeLessThanOrEqual(600 - 28);
      await Area.over(0.6, 0.3);
      await bench.page.keyboard.press("a");
      await expect.poll(() => bench.results.locator(".readout").innerText()).toContain("dB");
      await bench.page.screenshot({ path: join(tmpdir(), `volterine-small-${scheme}.png`) });
    }
  });

  it("keeps a tab for each run, closes and brings back one, and makes none that is there already", async () => {
    await Area.ran("rowed");
    const tabs = bench.results.getByRole("tablist", { name: "Results" }).getByRole("tab");
    await expect.poll(() => tabs.allTextContents()).toEqual(["Transient 1"]);
    // The same circuit and settings: no second result, unless it is asked for.
    await bench.page.keyboard.press("Control+Enter");
    await bench.results.getByRole("status").filter({ hasText: "Same circuit and settings" }).waitFor();
    await bench.results.getByRole("button", { name: "Run anyway" }).click();
    await expect.poll(() => tabs.allTextContents(), LONG).toEqual(["Transient 1", "Transient 2"]);
    // In a row too narrow for them the one in front is in sight.
    const row = bench.results.getByRole("tablist", { name: "Results" });
    await row.evaluate((element) => {
      element.style.setProperty("width", "150px");
    });
    for (const tab of [tabs.first(), tabs.last()]) {
      await tab.evaluate((element) => {
        element.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      });
      await expect.poll(() => tab.evaluate((element) => element.getBoundingClientRect().right)).toBeLessThan(170);
      await expect
        .poll(() => tab.evaluate((element) => element.getBoundingClientRect().left))
        .toBeGreaterThanOrEqual(0);
    }
    await row.evaluate((element) => element.style.removeProperty("width"));
    await tabs.first().click();
    await bench.results.getByRole("button", { name: "Close Transient 1" }).click();
    await expect.poll(() => tabs.allTextContents()).toEqual(["Transient 2"]);
    await bench.results.getByRole("button", { name: "Undo", exact: true }).click();
    await expect.poll(() => tabs.allTextContents()).toEqual(["Transient 1", "Transient 2"]);
    await tabs.first().dblclick();
    await bench.results.getByLabel("Name of the result").fill("first try");
    await bench.page.keyboard.press("Enter");
    await expect.poll(() => tabs.first().innerText()).toBe("first try");
    await tabs.last().click({ button: "right" });
    await bench.results.getByRole("menuitem", { name: "Close the others" }).click();
    await expect.poll(() => tabs.allTextContents()).toEqual(["Transient 2"]);
  });
});
