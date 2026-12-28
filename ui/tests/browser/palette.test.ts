/** The converter offered where a wire ends, and the palette, with a real pointer and keys in both themes. */

import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { Bench } from "./Bench";

let bench = new Bench();

/** What the suite reads of the window. */
class Sight {
  /** Writes a picture of the window when `SHOTS` names a folder. */
  public static async picture(name: string): Promise<void> {
    const folder = process.env["SHOTS"];
    if (folder !== undefined) {
      await bench.page.screenshot({ path: join(folder, `${name}.png`) });
    }
  }

  public static hint(): Promise<string> {
    return bench.page.locator(".hint-line").innerText();
  }

  /** The lit terminals of one kind. */
  public static lit(kind: string): Promise<number> {
    return bench.page.locator(`svg.canvas .target.${kind}`).count();
  }

  /** The parts and wires of the saved drawing. */
  public static async drawn(): Promise<{ parts: string[]; wires: number }> {
    const design = await bench.saved("palette");
    return { parts: design.components.map((each) => each.part), wires: design.wires.length };
  }

  /** A flip-flop, and a resistor and an LED to ground. */
  public static async lamp(): Promise<void> {
    await bench.place("D flip-flop", 0, 0);
    await bench.place("Resistor", 18, -2);
    await bench.place("LED", 27, -2);
    await bench.page.keyboard.press("g");
    await bench.click(30, 4);
    await bench.page.keyboard.press("Escape");
    for (const [from, to] of [
      [
        [21, -2],
        [24, -2],
      ],
      [
        [30, -2],
        [30, 4],
      ],
    ] satisfies [[number, number], [number, number]][]) {
      await bench.page.keyboard.press("w");
      await bench.click(...from);
      await bench.click(...to);
      await bench.page.keyboard.press("Escape");
    }
  }
}

describe.each(["light", "dark"] as const)("the converter on the spot, %s", (theme) => {
  beforeAll(async () => {
    bench = new Bench();
    await bench.start();
    await bench.open(theme, 1440, 860);
    await bench.newProject("palette");
    await Sight.lamp();
  });

  afterAll(async () => {
    await bench.stop();
  });

  it("lights what a digital wire in hand may end on, and filters the palette to it", async () => {
    await bench.click(3, -2);
    await bench.move(10, -6);
    expect(await Sight.lit("converts")).toBeGreaterThan(0);
    expect(await Sight.lit("never")).toBeGreaterThan(0);
    expect(await bench.page.locator(".palette .joins").innerText()).toContain("digital wire");
    expect(await bench.part("Inverter (NOT)").count()).toBe(1);
    expect(await bench.part("Resistor").count()).toBe(0);
    await Sight.picture(`${theme}-wire-in-hand`);
  });

  it("shows the converter at the end in two moves and takes it with a third", async () => {
    const before = await Sight.drawn();
    await bench.click(15, -2);
    await bench.page.locator("svg.canvas .offer").waitFor();
    expect(await Sight.hint()).toBe("Enter: place Logic output (0 V, 5 V, 50 Ω) · Esc: back");
    await Sight.picture(`${theme}-offer`);
    expect(await Sight.drawn()).toEqual(before);
    await bench.page.keyboard.press("Enter");
    const after = await Sight.drawn();
    expect(after.parts).toEqual([...before.parts, "logic-output"]);
    await Sight.picture(`${theme}-placed`);
    await bench.page.keyboard.press("Control+z");
    expect(await Sight.drawn()).toEqual(before);
    await bench.page.keyboard.press("Control+Shift+z");
  });

  it("goes back to the wire on Escape and drops it on the next", async () => {
    await bench.click(3, 2);
    await bench.click(15, -2);
    await bench.page.locator("svg.canvas .offer").waitFor();
    await bench.page.keyboard.press("Escape");
    expect(await bench.page.locator("svg.canvas .offer").count()).toBe(0);
    expect(await Sight.hint()).toContain("Click to end or turn");
    await bench.page.keyboard.press("Escape");
    await bench.page.keyboard.press("Escape");
  });

  it("puts a part taken from the palette on the wire's end", async () => {
    const before = await Sight.drawn();
    await bench.click(3, 2);
    await bench.part("Inverter (NOT)").click();
    await bench.move(10, 8);
    await Sight.picture(`${theme}-tied`);
    await bench.click(10, 8);
    const after = await Sight.drawn();
    expect(after.parts).toEqual([...before.parts, "inverter"]);
    expect(after.wires).toBeGreaterThan(before.wires);
  });

  it("finds a part by the simulator's name and takes the first on Enter", async () => {
    await bench.page.keyboard.press("/");
    await bench.page.keyboard.type("vth0");
    await Sight.picture(`${theme}-search`);
    await bench.page.keyboard.press("Enter");
    expect(await Sight.hint()).toContain("Click to place");
    await bench.page.keyboard.press("Escape");
  });

  it("keeps a favourite and the parts last placed over a reload and in another project", async () => {
    await bench.search.fill("capacitor");
    await bench.page.getByRole("button", { name: "Favourite Capacitor", exact: true }).click();
    await bench.search.fill("");
    await bench.page.reload();
    await bench.part("Resistor").waitFor();
    const kept = bench.page.getByRole("group", { name: "Favourites" });
    await kept.getByRole("button", { name: "Capacitor", exact: true }).waitFor();
    const recent = bench.page.getByRole("group", { name: "Last placed" });
    expect(await recent.getByRole("button", { name: "Inverter (NOT)", exact: true }).count()).toBe(1);
    await bench.newProject("second");
    await kept.getByRole("button", { name: "Capacitor", exact: true }).waitFor();
    await Sight.picture(`${theme}-shelf`);
  });

  it("opens one group at a time under the heading of its type", async () => {
    const palette = bench.page.locator(".palette");
    await palette.getByRole("button", { name: "Transistors" }).click();
    await palette.getByRole("button", { name: "Bipolar" }).click();
    expect(await palette.locator("button.group[aria-expanded='true']").count()).toBe(2);
    await Sight.picture(`${theme}-groups`);
    await palette.getByRole("button", { name: "Logic", exact: true }).click();
    expect(await bench.part("NPN").count()).toBe(0);
    expect(await bench.part("Inverter (NOT)").count()).toBe(1);
  });
});
