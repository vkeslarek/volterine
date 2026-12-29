//! A board made with a real pointer and keys, saved, closed, opened and run again; and a histogram and a scatter of it.

import { cpSync, readFileSync } from "node:fs";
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

  /** Opens the project `name`, which has a board. */
  public static async opened(name: string): Promise<void> {
    await bench.page.getByRole("button", { name: "Open", exact: true }).click();
    await bench.page.getByRole("textbox", { name: "Folder" }).fill(join(bench.folder, name));
    await bench.page.getByRole("dialog").getByRole("button", { name: "Open", exact: true }).click();
    await bench.page.getByRole("tab", { selected: true }).filter({ hasText: name }).waitFor();
    await bench.results.locator(".card").first().waitFor();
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

  /** Whether the person sees more than half of the plot `at`, inside the board. */
  public static sighted(at: number): Promise<boolean> {
    return Desk.plots()
      .nth(at)
      .evaluate((card) => {
        const own = card.getBoundingClientRect();
        const board = card.parentElement?.getBoundingClientRect() ?? own;
        const seen = Math.min(own.bottom, board.bottom) - Math.max(own.top, board.top);
        return seen > Math.min(own.height, board.height) / 2;
      });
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
    // The server reads the catalog at its first page, some seconds that are of the program's start and of no test.
    await bench.open();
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
    for (let step = 0; step < 5; step += 1) {
      await first.getByRole("button", { name: "Size of the plot" }).press("ArrowLeft");
    }
    await second.getByRole("button", { name: "Move the plot" }).press("ArrowRight");
    await second.getByRole("button", { name: "Move the plot" }).press("ArrowUp");
    // The curve that only the second has is carried to the first.
    await second.locator(".legend li").nth(1).dragTo(first.locator(".card-body"));
    await expect.poll(() => first.locator(".legend li").count()).toBe(2);
    expect(await second.locator(".legend li").count()).toBe(1);
    await Desk.cursor("a", 0.5);
    await first.locator(".readout table").waitFor();
    // The corner that sizes a plot covers nothing: the last measurement can still be taken out.
    await first
      .getByRole("button", { name: /^Measure the curve/ })
      .first()
      .click();
    await first
      .getByRole("combobox", { name: /^Measure / })
      .first()
      .selectOption("rise_time");
    const remove = first.getByRole("button", { name: /^Remove measurement/ });
    await remove.waitFor();
    const pressed = await remove.evaluate((button) => {
      button.scrollIntoView({ block: "end" });
      const at = button.getBoundingClientRect();
      return button.contains(document.elementFromPoint(at.right - 6, at.bottom - 5));
    });
    expect(pressed).toBe(true);
    // Under the sheet, a plot added below what is in view is brought into it.
    await bench.page.keyboard.press("F4");
    await Desk.add("Curves");
    await expect.poll(() => Desk.sighted(2)).toBe(true);
    await Desk.plots().nth(2).getByRole("button", { name: "Delete the plot" }).click();
    await bench.page.keyboard.press("F4");
    // Dragged, a plot shows where it lands before it is let go; taken back, nothing is changed.
    const stood = await Desk.shown();
    const handle = await second.getByRole("button", { name: "Move the plot" }).boundingBox();
    const height = (await second.boundingBox())?.height ?? 0;
    const [across, down] = [(handle?.x ?? 0) + 5, (handle?.y ?? 0) + 5];
    await bench.page.mouse.move(across, down);
    await bench.page.mouse.down();
    await bench.page.mouse.move(across, down + height, { steps: 4 });
    await expect.poll(() => Desk.shown()).not.toEqual(stood);
    await bench.page.mouse.move(across, down, { steps: 4 });
    await bench.page.mouse.up();
    await expect.poll(() => Desk.shown()).toEqual(stood);
    const made = await Desk.shown();
    expect(made.map((plot) => plot.split(" [")[0])).toEqual(["Input", ""]);

    await bench.saved("boarded");
    const file = readFileSync(join(bench.folder, "boarded", "plots.json"), "utf8");
    expect(file).toContain('"title":"Input"');
    await bench.open();
    await Desk.opened("boarded");
    await bench.page.keyboard.press("F4");
    await expect.poll(() => Desk.shown()).toEqual(made);
    await Desk.plots().first().locator(".readout table").waitFor();
    // Run again: the same board on the new result.
    await bench.page.keyboard.press("Control+Enter");
    expect(await bench.ended()).toContain("Done");
    await expect.poll(() => Desk.shown()).toEqual(made);
    // Another project and back: the board is scrolled as it was left, not moved to a plot of it.
    const board = bench.results.getByRole("group", { name: "Board of plots" });
    await bench.page.keyboard.press("F4");
    await board.evaluate((element) => {
      element.scrollTop = 40;
    });
    cpSync(join(bench.folder, "boarded"), join(bench.folder, "twin"), { recursive: true });
    await Desk.opened("twin");
    await bench.page.getByRole("tab", { name: "boarded" }).click();
    await expect.poll(() => board.evaluate((element) => element.scrollTop)).toBe(40);
  });

  it("a histogram and a scatter", async () => {
    await bench.open();
    await Desk.ran("counted");
    await Desk.add("Histogram");
    const histogram = Desk.plots().nth(1);
    await histogram.getByRole("img", { name: "Histogram" }).locator("rect").first().waitFor({ state: "attached" });
    const bars = histogram.getByRole("img", { name: "Histogram" }).locator("rect");
    expect(await bars.count()).toBe(40);
    // While the new count is made, the old numbers are told as old.
    let release = (): void => undefined;
    const held = new Promise<void>((done) => {
      release = done;
    });
    await bench.page.route("**/*", async (route) => {
      if ((route.request().postData() ?? "").includes('"statistics"')) {
        await held;
      }
      await route.fallback();
    });
    await histogram.getByRole("button", { name: "More bins" }).click();
    await histogram.locator("[aria-busy=true]").waitFor();
    release();
    await expect.poll(() => bars.count()).toBe(80);
    await histogram.locator("[aria-busy=false]").waitFor();
    await Desk.add("Scatter");
    const scatter = Desk.plots().nth(2);
    await bench.results.getByRole("navigation", { name: "Signals" }).locator(".signal").nth(1).click();
    await expect.poll(() => scatter.locator(".statistics-top").innerText()).toContain("slope");
    await Desk.cursor("a", 0.2);
    await Desk.cursor("b", 0.6);
    await expect.poll(() => histogram.innerText()).toContain("between A and B");
    await expect.poll(() => scatter.innerText()).toContain("between A and B");
    // Of an AC result the curves have a phase to wrap; a histogram, which draws none, offers nothing to wrap.
    await bench.page.keyboard.press("F4");
    expect(await bench.run("AC")).toContain("Done");
    await bench.results.getByRole("checkbox", { name: "wrap phase" }).waitFor();
    await Desk.add("Histogram");
    await expect.poll(() => bench.results.getByRole("img", { name: "Histogram" }).count()).toBe(1);
    expect(await bench.results.getByRole("checkbox", { name: "wrap phase" }).count()).toBe(1);
  });
});
