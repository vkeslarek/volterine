//! What the plot calls its curves, what it says where there is no data and what stays in view: each fault of the first
//! verdict on the results area, and the cases beside it, with a real pointer.

import { truncateSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { Bench } from "./Bench";

const bench = new Bench();

/** What these tests read of the results and do on them. */
class Area {
  /** The names of the curves, with what is said of a missing one. */
  public static legend(): Promise<string[]> {
    return bench.results.locator(".legend li span:not(.swatch), .legend li em").allInnerTexts();
  }

  public static async point(across: number, down: number): Promise<[number, number]> {
    const box = await bench.results.getByRole("application", { name: "Plot" }).boundingBox();
    return [(box?.x ?? 0) + across * (box?.width ?? 0), (box?.y ?? 0) + down * (box?.height ?? 0)];
  }

  /**
   * Waits until the run under way has been looked at again and what it found taken in: the page asks after a job only
   * once it is done with the answer before, so the third question follows two answers taken in whole.
   */
  public static async looked(): Promise<void> {
    for (let question = 0; question < 3; question += 1) {
      await bench.page.waitForRequest((request) => (request.postData() ?? "").includes("poll_job"), {
        timeout: 120_000,
      });
    }
  }

  /**
   * Stands cursor `key` at a share of the plot. The readings that open beside it make the plot narrower, so the hand goes
   * again when the plot changed under it; once it rests on the plot, the page keeps its place.
   */
  public static async cursor(key: "a" | "b" | "m", across: number): Promise<void> {
    let went: [number, number];
    do {
      went = await Area.point(across, 0.4);
      await bench.page.mouse.move(...went);
    } while (String(await Area.point(across, 0.4)) !== String(went));
    await bench.page.keyboard.press(key);
  }

  /** The readout in one line. */
  public static async readout(): Promise<string> {
    return (await bench.results.locator(".readout").innerText()).replace(/\s+/g, " ");
  }

  /** The names of the signals the list shows as drawn. */
  public static drawn(): Promise<string[]> {
    return bench.results.locator('.signals button[aria-pressed="true"] .name').allInnerTexts();
  }

  /** A sine through the low-pass, with a probe on the output, run over time. */
  public static async ran(name: string, source = "Sine voltage"): Promise<void> {
    await bench.newProject(name);
    await bench.lowPass(source);
    await Area.probe(13, 0);
    expect(await bench.run("Transient")).toContain("Done");
    await bench.results.locator(".legend li").first().waitFor();
  }

  /** Puts a probe and, when given, types its name over the one offered. */
  public static async probe(x: number, y: number, name?: string): Promise<void> {
    await bench.page.keyboard.press("p");
    await bench.click(x, y);
    if (name !== undefined) {
      await bench.enter(bench.field("Name"), name);
    }
    // A click on empty sheet leaves the name, which has the keys.
    await bench.click(25, -4);
  }

  /** Renames the part at a grid point. */
  public static async rename(x: number, y: number, name: string): Promise<void> {
    await bench.click(x, y);
    await bench.enter(bench.field("Name"), name);
    await bench.click(25, -4);
  }

  /** Runs again with the last settings and waits for the end; `anyway` where a result already is what it makes. */
  public static async again(anyway = false): Promise<void> {
    const before = await bench.results.locator(".results-about").innerText();
    await bench.page.keyboard.press("Control+Enter");
    if (anyway) {
      await bench.results.getByRole("button", { name: "Run anyway" }).click();
    }
    await expect.poll(() => bench.results.locator(".results-about").innerText()).not.toBe(before);
    await bench.ended();
  }

  /**
   * Sets the stop time of the transient and its largest step, and runs. A long run has its step written: the app's
   * own, from the source, would be refused.
   */
  public static async stopAt(stop: string, wait = true, step = ""): Promise<void> {
    await bench.page.keyboard.press("F5");
    await bench.page.getByRole("radio", { name: "Transient" }).click();
    await bench.enter(bench.page.getByRole("dialog").getByLabel("stop time (s)"), stop);
    await bench.more();
    await bench.enter(bench.page.getByRole("dialog").getByLabel("largest step (s)"), step);
    await bench.page.getByRole("dialog").getByRole("button", { name: "Run", exact: true }).click();
    if (wait) {
      await bench.ended();
    }
  }

  public static async open(directory: string): Promise<void> {
    await bench.page.getByRole("button", { name: "Open", exact: true }).click();
    await bench.page.getByRole("textbox", { name: "Folder" }).fill(directory);
    await bench.page.getByRole("dialog").getByRole("button", { name: "Open", exact: true }).click();
  }

  public static shot(name: string): Promise<Buffer> {
    return bench.page.screenshot({ path: join(tmpdir(), `volterine-${name}.png`) });
  }
}

describe("the curves of the results", () => {
  beforeAll(async () => {
    await bench.start();
  });
  afterAll(async () => {
    await bench.stop();
  });
  afterEach(async (context) => {
    if (context.task.result?.state === "fail") {
      await Area.shot(`fail-${context.task.name.slice(0, 30).replaceAll(" ", "-")}`);
    }
  });
  beforeEach(async () => {
    await bench.open();
  });

  it("follows a probe dragged to another net, before and after a new run", async () => {
    await Area.ran("follows");
    await Area.cursor("a", 0.3);
    await expect.poll(() => Area.readout()).toMatch(/probe1 -?[\d.]+ \S?V/);
    const output = await Area.readout();
    await bench.drag([14.2, -1.2], [4.2, -1.2]);
    await expect.poll(() => Area.readout()).toMatch(/probe1 -?[\d.]+ \S?V/);
    await expect.poll(() => Area.readout()).not.toBe(output);
    const source = await Area.readout();
    expect(await Area.drawn()).toEqual(["probe1"]);
    await Area.again();
    expect(await Area.legend()).toEqual(["probe1"]);
    await expect.poll(() => Area.readout()).toBe(source);
    expect(await Area.drawn()).toEqual(["probe1"]);
  });

  it("runs the analysis of a marked result at Run again", async () => {
    await bench.newProject("again");
    await bench.lowPass();
    await bench.click(0, 6);
    await bench.enter(bench.field("AC magnitude (V)"), "1");
    await Area.probe(13, 0);
    expect(await bench.run("AC")).toContain("Done");
    expect(await bench.run("Transient")).toContain("Done");
    await bench.results.getByRole("tab", { name: "AC" }).click();
    await bench.click(8, 0);
    await bench.enter(bench.field("Resistance (Ω)"), "10k");
    const mark = bench.results.locator(".result-notes.stale");
    await bench.results.getByRole("button", { name: "Run again" }).click();
    await mark.waitFor({ state: "detached" });
    expect(await bench.results.getByRole("tab", { name: "AC 2" }).getAttribute("aria-selected")).toBe("true");
  });

  it("leaves the view to the person while a run goes, in its project and in another", async () => {
    await bench.newProject("other");
    await bench.lowPass();
    await bench.click(0, 6);
    await bench.enter(bench.field("AC magnitude (V)"), "1");
    await Area.probe(13, 0);
    expect(await bench.run("AC")).toContain("Done");
    await bench.newProject("busy");
    await bench.lowPass("Sine voltage");
    await bench.click(0, 6);
    await bench.enter(bench.field("AC magnitude (V)"), "1");
    await Area.probe(13, 0);
    expect(await bench.run("AC")).toContain("Done");
    await Area.stopAt("1000", false, "10");
    // The transient's own words, such as `0.2 s, 40 points`: the AC's speak of points too, before it has any.
    await expect
      .poll(() => bench.results.locator(".results-about").innerText(), { timeout: 200_000 })
      .toMatch(/^[\d.]+ s, [1-9]/);
    await bench.results.getByRole("tab", { name: "AC" }).click();
    await Area.looked();
    expect(await bench.results.getByRole("tab", { name: "AC" }).getAttribute("aria-selected")).toBe("true");
    await bench.page.getByRole("tab", { name: "other" }).click();
    await Area.looked();
    expect(await Area.legend()).toEqual(["probe1"]);
    expect(await bench.results.locator(".results-empty").count()).toBe(0);
    // A run started here leaves the other project's going, which is stopped there and keeps what came.
    await bench.click(8, 0);
    await bench.enter(bench.field("Resistance (Ω)"), "2k");
    await bench.page.keyboard.press("Control+Enter");
    await bench.results.locator(".run-state.done").waitFor();
    await bench.page.getByRole("tab", { name: "busy" }).click();
    await bench.results.getByRole("tab", { name: "Transient" }).click();
    await bench.results.getByRole("button", { name: "Stop", exact: true }).click();
    await expect.poll(() => bench.results.innerText()).toContain("what came is kept");
  });

  it("says no value where a shorter or a cancelled run has no data", async () => {
    await Area.ran("shorter");
    await Area.cursor("a", 0.2);
    // The first cursor opens the panel and narrows the plot: the next place is measured after that.
    await expect.poll(() => Area.readout()).toContain("probe1");
    await Area.cursor("b", 0.9);
    await expect.poll(() => Area.readout()).toMatch(/Δy -?[\d.]+/);
    await Area.cursor("m", 0.9);
    await expect.poll(() => bench.results.locator(".marker-row").innerText()).toMatch(/V/);
    await Area.stopAt("0.3m");
    // What lies beyond the shorter run is let go, and the plot says which.
    await expect
      .poll(() => bench.results.getByRole("status").filter({ hasText: "let go" }).innerText())
      .toContain("let go: cursor B, M1");
    expect(await Area.readout()).toMatch(/A [\d.]+ µs probe1 -?[\d.]+ \S?V/);
    expect(await bench.results.locator(".marker-row").count()).toBe(0);
    await Area.shot("shorter");
    expect(await bench.results.locator('[data-mark="B"] circle').count()).toBe(0);
  });

  it("keeps the curves and cursors over a run cancelled after a complete one, whole on disk", async () => {
    await Area.ran("cancelled");
    await Area.cursor("a", 0.5);
    await Area.stopAt("1000", false, "10");
    await expect
      .poll(() => bench.results.locator(".results-about").innerText(), { timeout: 200_000 })
      .toMatch(/^[\d.]+ s, [1-9]/);
    await bench.results.getByRole("button", { name: "Stop", exact: true }).click();
    await expect.poll(() => bench.results.innerText()).toContain("what came is kept");
    expect(await Area.legend()).toEqual(["probe1"]);
    await expect.poll(() => Area.readout()).toMatch(/probe1 -?[\d.]+ \S?V/);
    await bench.saved("cancelled");
    await bench.open();
    await Area.open(`${bench.folder}/cancelled`);
    await expect.poll(() => bench.results.innerText()).toContain("what came is kept");
    expect(await bench.results.getByRole("alert").count()).toBe(0);
  });

  it("keeps the width of the plot at the first cursor and tells the value of a marker", async () => {
    await Area.ran("width");
    const width = async () => (await bench.results.getByRole("application", { name: "Plot" }).boundingBox())?.width;
    // With nothing to read the panel is a strip; the first cursor opens it, and no later one moves the plot.
    const before = (await width()) ?? 0;
    await Area.cursor("a", 0.3);
    await expect.poll(() => Area.readout()).toContain("probe1");
    const open = (await width()) ?? 0;
    expect(before - open).toBeGreaterThan(200);
    await Area.cursor("m", 0.6);
    await expect.poll(() => bench.results.locator(".marker-row").innerText()).toMatch(/µs\s+-?[\d.]+ \S?V/);
    expect(await width()).toBe(open);
  });

  it("gives a probe laid while the area is closed its curve after the next run", async () => {
    await Area.ran("closed");
    await bench.page.keyboard.press("Shift+F4");
    await Area.probe(3, 0, "input");
    await bench.page.keyboard.press("Control+Enter");
    await bench.results.locator(".run-state.done").waitFor();
    await expect.poll(() => Area.legend()).toEqual(["probe1", "input"]);
  });

  it("says nothing of a result replaced by the run that the person started", async () => {
    await Area.ran("replaced");
    await Area.cursor("a", 0.2);
    await Area.cursor("b", 0.7);
    // A measurement and a computed curve ask about the result too, and must not tell of the one a run replaces.
    await bench.results.getByRole("combobox", { name: "Add a measurement" }).selectOption("0 maximum");
    await bench.results.getByRole("button", { name: "Expression" }).click();
    const field = bench.results.getByRole("textbox", { name: "Expression" });
    await field.fill("probe1 * 2");
    await field.press("Enter");
    await expect.poll(() => Area.legend()).toEqual(["probe1", "probe1 * 2"]);
    // Computations that are slow to arrive, so that the run that follows replaces what they were asked of.
    await bench.page.route("**/*", async (route) => {
      if (/"name":"(expression|measurement)"/.test(route.request().postData() ?? "")) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }
      await route.continue();
    });
    for (let run = 0; run < 2; run += 1) {
      await Area.again(true);
    }
    await expect.poll(() => bench.results.locator(".measures strong").count()).toBe(1);
    expect(await bench.page.locator(".status").innerText()).not.toMatch(/replaced|gone/);
  });

  it("says in the area that a damaged result is gone, at a reopen and under an open plot", async () => {
    await Area.ran("damaged");
    await bench.saved("damaged");
    const results = (number: number) =>
      join(bench.folder, "damaged", "target", "results", `transient-${String(number)}`);
    unlinkSync(join(results(1), "s0.f64"));
    await bench.page.mouse.move(...(await Area.point(0.5, 0.5)));
    await bench.page.mouse.wheel(0, -200);
    const note = bench.results.getByRole("alert");
    await note.waitFor();
    expect(await note.innerText()).toContain("This result is gone");
    expect(await note.innerText()).not.toContain(bench.folder);
    await bench.results.getByRole("button", { name: "Run again" }).click();
    await bench.results.locator(".legend li").first().waitFor();
    await bench.ended();
    // The new result is the one in front, which the project keeps.
    await bench.saved("damaged");
    truncateSync(join(results(2), "x.index.f64"), 16);
    await bench.open();
    await Area.open(`${bench.folder}/damaged`);
    const reopened = bench.results.getByRole("alert");
    await reopened.waitFor();
    expect(await reopened.innerText()).toContain("x.index.f64");
  });
});
