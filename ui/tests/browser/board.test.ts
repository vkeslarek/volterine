//! A board made with a real pointer and keys, saved, closed, opened and run again; and a histogram and a scatter of it.

import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { Bench } from "./Bench";

const bench = new Bench();

/** What these tests do on the board. */
class Desk {
  /** A low-pass driven by a pulse, its output probed, run over time. */
  public static async ran(name: string): Promise<void> {
    await bench.newProject(name);
    await bench.lowPass("Pulse voltage");
    await bench.page.keyboard.press("p");
    await bench.click(13, 0);
    expect(await bench.run("Transient")).toContain("Done");
    await bench.results.locator(".legend li").first().waitFor();
    await bench.page.keyboard.press("F4");
  }

  public static plots() {
    return bench.results.locator(".card");
  }

  /** The title, place and curves of each plot, as they are shown. */
  public static shown(): Promise<string[]> {
    return Desk.plots().evaluateAll((cards) =>
      cards.map((card) => {
        const title = card.querySelector("input")?.value ?? "";
        const curves = [...card.querySelectorAll(".legend li span:not(.swatch)")].map((each) => each.textContent);
        const place = card instanceof HTMLElement ? `${card.style.gridColumn} / ${card.style.gridRow}` : "";
        return `${title} [${curves.join(", ")}] ${place}`;
      }),
    );
  }

  public static async add(kind: string): Promise<void> {
    await bench.results.getByRole("button", { name: "Add plot" }).click();
    await bench.results.getByRole("button", { name: kind, exact: true }).click();
  }

  /** Puts cursor `key` at `across` of the first plot. */
  public static async cursor(key: string, across: number): Promise<void> {
    const box = await Desk.plots().first().getByRole("application", { name: "Plot" }).boundingBox();
    await bench.page.mouse.move((box?.x ?? 0) + across * (box?.width ?? 0), (box?.y ?? 0) + (box?.height ?? 0) / 2);
    await bench.page.keyboard.press(key);
  }
}

describe("the board", () => {
  beforeAll(async () => {
    await bench.start();
  });
  afterAll(async () => {
    await bench.stop();
  });
  afterEach(async (context) => {
    if (context.task.result?.state === "fail") {
      await bench.page.screenshot({ path: join(tmpdir(), "volterine-fail-board.png") });
    }
  });

  it("make a board, close, reopen, run again", async () => {
    await bench.open();
    await Desk.ran("boarded");
    await Desk.add("Curves");
    // A plot keeps its name wherever it is moved to.
    const first = bench.results.getByRole("region", { name: "Transient plot" });
    const second = bench.results.getByRole("region", { name: "Input" });
    await bench.enter(Desk.plots().nth(1).getByRole("textbox", { name: "Plot title" }), "Input");
    await bench.results.getByRole("navigation", { name: "Signals" }).locator(".signal").nth(1).click();
    await first.getByRole("button", { name: "Size of the plot" }).press("ArrowLeft");
    for (let step = 0; step < 4; step += 1) {
      await first.getByRole("button", { name: "Size of the plot" }).press("ArrowLeft");
    }
    await second.getByRole("button", { name: "Move the plot" }).press("ArrowRight");
    await second.getByRole("button", { name: "Move the plot" }).press("ArrowUp");
    // A third, deleted: it stays deleted.
    await Desk.add("Curves");
    await Desk.plots().nth(2).getByRole("button", { name: "Delete the plot" }).click();
    await Desk.plots().nth(2).waitFor({ state: "detached" });
    // The curve that only the second has is carried to the first.
    await second.locator(".legend li").nth(1).dragTo(first.locator(".card-body"));
    await expect.poll(() => first.locator(".legend li").count()).toBe(2);
    expect(await second.locator(".legend li").count()).toBe(1);
    await Desk.cursor("a", 0.5);
    await first.locator(".readout table").waitFor();
    const made = await Desk.shown();
    expect(made.map((plot) => plot.split(" [")[0])).toEqual(["Input", ""]);

    await bench.saved("boarded");
    const file = readFileSync(join(bench.folder, "boarded", "plots.json"), "utf8");
    expect(file).toContain('"title":"Input"');
    await bench.open();
    await bench.page.getByRole("button", { name: "Open", exact: true }).click();
    await bench.page.getByRole("textbox", { name: "Folder" }).fill(join(bench.folder, "boarded"));
    await bench.page.getByRole("dialog").getByRole("button", { name: "Open", exact: true }).click();
    await bench.results.locator(".card").first().waitFor();
    await bench.page.keyboard.press("F4");
    await expect.poll(() => Desk.shown()).toEqual(made);
    await Desk.plots().first().locator(".readout table").waitFor();
    // Run again: the same board on the new result.
    await bench.page.keyboard.press("Control+Enter");
    expect(await bench.ended()).toContain("Done");
    await expect.poll(() => Desk.shown()).toEqual(made);
  });

  it("a histogram and a scatter", async () => {
    await bench.open();
    await Desk.ran("counted");
    await Desk.add("Histogram");
    const histogram = Desk.plots().nth(1);
    await histogram.getByRole("img", { name: "Histogram" }).locator("rect").first().waitFor({ state: "attached" });
    const bars = histogram.getByRole("img", { name: "Histogram" }).locator("rect");
    expect(await bars.count()).toBe(40);
    await histogram.getByRole("button", { name: "More bins" }).click();
    await expect.poll(() => bars.count()).toBe(80);
    await Desk.add("Scatter");
    const scatter = Desk.plots().nth(2);
    await bench.results.getByRole("navigation", { name: "Signals" }).locator(".signal").nth(1).click();
    await expect.poll(() => scatter.locator(".statistics-top").innerText()).toContain("slope");
    await Desk.cursor("a", 0.2);
    await Desk.cursor("b", 0.6);
    await expect.poll(() => histogram.innerText()).toContain("between A and B");
    await expect.poll(() => scatter.innerText()).toContain("between A and B");
  });
});
