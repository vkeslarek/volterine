/** Wires of two types drawn with the pointer: how they look, what is refused and offered, and a run of both. */

import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { Bench } from "./Bench";

const bench = new Bench();

/** What the suite reads of the sheet. */
class Sight {
  /** Writes a picture of the window when `SHOTS` names a folder. */
  public static async picture(name: string): Promise<void> {
    const folder = process.env["SHOTS"];
    if (folder !== undefined) {
      await bench.page.screenshot({ path: join(folder, `${name}.png`) });
    }
  }

  /** The stroke colours of the wires, once each. */
  public static async inks(): Promise<string[]> {
    const found = await bench.page
      .locator("svg.canvas path.wire")
      .evaluateAll((wires) => wires.map((wire) => getComputedStyle(wire).stroke));
    return [...new Set(found)].sort();
  }

  /** The lowest contrast of a wire's stroke against the sheet, as WCAG counts it. */
  public static async contrast(): Promise<number> {
    const ground = await bench.page.locator("svg.canvas").evaluate((canvas) => {
      let found: Element | null = canvas;
      while (found !== null && getComputedStyle(found).backgroundColor === "rgba(0, 0, 0, 0)") {
        found = found.parentElement;
      }
      return getComputedStyle(found ?? document.body).backgroundColor;
    });
    const inks = await Sight.inks();
    const light = (colour: string): number => {
      const [red = 0, green = 0, blue = 0] = (colour.match(/[\d.]+/g) ?? []).slice(0, 3).map((part) => {
        const share = Number(part) / 255;
        return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    };
    const under = light(ground);
    return Math.min(...inks.map((ink) => (Math.max(light(ink), under) + 0.05) / (Math.min(light(ink), under) + 0.05)));
  }

  /** How many wire paths are drawn. */
  public static wires(): Promise<number> {
    return bench.page.locator("svg.canvas path.wire").count();
  }

  /** A wire from the first point to the second. */
  public static async wire(from: [number, number], to: [number, number]): Promise<void> {
    await bench.page.keyboard.press("w");
    await bench.click(...from);
    await bench.click(...to);
    await bench.page.keyboard.press("Escape");
  }

  /** Zooms out about the middle of the sheet until the status bar reads at most `percent`. */
  public static async zoomOut(percent: number): Promise<void> {
    await bench.page.locator("svg.canvas").hover();
    for (let step = 0; step < 30; step += 1) {
      const read = await bench.page.locator(".status .mono").last().innerText();
      if (Number.parseInt(read, 10) <= percent) {
        return;
      }
      await bench.page.mouse.wheel(0, 100);
    }
  }
}

describe("typed wires", () => {
  beforeAll(async () => {
    await bench.start();
    await bench.open("light", 1500, 900);
    await bench.newProject("typed");
    await bench.unfold();
  });

  afterAll(async () => {
    await bench.stop();
  });

  it("draws logic and electrical wires apart", async () => {
    await bench.place("Clock", 0, 0);
    await bench.place("Inverter (NOT)", 9, 0);
    await bench.place("AND", 18, 0);
    await bench.place("Logic output", 27, 0);
    await bench.place("Resistor", 36, 0);
    await bench.page.keyboard.press("g");
    await bench.click(39, 6);
    await bench.page.keyboard.press("Escape");
    await Sight.wire([3, 0], [6, 0]);
    await Sight.wire([12, 0], [15, -1]);
    await Sight.wire([4, 0], [15, 1]);
    await Sight.wire([21, 0], [24, 0]);
    await Sight.wire([30, 0], [33, 0]);
    await Sight.wire([39, 0], [39, 6]);
    await expect.poll(() => bench.page.locator(".status").innerText(), { timeout: 30_000 }).toContain("No problems");
    await Sight.picture("light");
    expect(await Sight.contrast()).toBeGreaterThanOrEqual(4.5);
    // The digital ink, the electrical one and the muted one of the ground wire.
    expect((await Sight.inks()).length).toBe(3);
    expect(await bench.page.locator("svg.canvas rect.connected").count()).toBeGreaterThan(4);
  });

  it("refuses a wire between the types and says what would join them", async () => {
    const before = await Sight.wires();
    await Sight.wire([22, 0], [33, 0]);
    expect(await Sight.wires()).toBe(before);
    await expect.poll(() => bench.page.locator(".status .notice").innerText()).toContain("a wire cannot join them");
    await Sight.picture("refused");
    await bench.page.locator(".status .notice").click();
  });

  it("offers the constant on a net nothing drives, and places it", async () => {
    await bench.place("Inverter (NOT)", 18, 10);
    await bench.page.keyboard.press("Control+s");
    await bench.page.locator("svg.canvas").click({ position: { x: 10, y: 10 } });
    const offer = bench.page.getByRole("button", { name: "Place Logic constant on U5.a" });
    await offer.waitFor();
    await Sight.picture("offer");
    await offer.click();
    await bench.page.keyboard.press("Control+s");
    await expect.poll(() => bench.page.locator(".status").innerText()).not.toContain("U5: terminal");
    await Sight.picture("offered");
  });

  it("places terminals on an AND and keeps a wired one", async () => {
    await bench.click(18, 0);
    await bench.enter(bench.field("Inputs"), "3");
    await expect.poll(() => bench.page.locator(".properties").innerText()).not.toContain("something lies");
    await Sight.picture("three-inputs");
    await Sight.wire([15, -3], [12, -3]);
    await bench.click(18, 0);
    await bench.enter(bench.field("Inputs"), "2");
    await expect.poll(() => bench.page.locator(".properties").innerText()).toContain("`U3.a[2]` is connected");
    await Sight.picture("wired-input");
    await bench.page.keyboard.press("Escape");
    await bench.page.keyboard.press("Control+z");
    await bench.click(18, 0);
    await bench.enter(bench.field("Inputs"), "2");
    await bench.page.keyboard.press("Escape");
  });

  it("reads both kinds with one probe tool and runs them", async () => {
    const tool = bench.page.getByRole("button", { name: "Probe", exact: true });
    await tool.click();
    await bench.click(13, 0);
    await bench.page.locator(".probe").waitFor();
    await tool.click();
    await bench.click(31, 0);
    await Sight.picture("probes");
    await expect.poll(() => bench.page.locator(".probe text.letter").allTextContents()).toEqual(["D", "V"]);
    const state = await bench.run("Transient");
    expect(state).not.toContain("failed");
    await Sight.picture("ran");
    await Sight.zoomOut(60);
    await Sight.picture("sixty");
  });

  it("refuses a current probe where no current flows", async () => {
    await bench.page.getByRole("button", { name: "Probe", exact: true }).click();
    await bench.click(6, 0);
    await bench.page.getByLabel("Reads", { exact: true }).selectOption("current");
    await expect.poll(() => bench.page.locator(".status .notice").innerText()).toContain("No current flows");
    await bench.page.locator(".status .notice").click();
  });

  it("keeps the types apart in the dark", async () => {
    await bench.page.keyboard.press("Control+s");
    await bench.open("dark", 1500, 900);
    await bench.page.getByRole("button", { name: "Open", exact: true }).click();
    await bench.page.getByRole("textbox", { name: "Folder" }).fill(`${bench.folder}/typed`);
    await bench.page.getByRole("dialog").getByRole("button", { name: "Open", exact: true }).click();
    await bench.page.locator(".symbol.placed").nth(1).waitFor();
    expect((await Sight.inks()).length).toBe(3);
    await Sight.picture("dark");
    expect(await Sight.contrast()).toBeGreaterThanOrEqual(4.5);
    await Sight.zoomOut(60);
    await Sight.picture("dark-sixty");
  });
});
