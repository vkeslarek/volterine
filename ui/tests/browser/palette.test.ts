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
    // Nothing is said of a drawing at rest.
    return bench.page
      .locator(".hint-line")
      .allInnerTexts()
      .then((said) => said.join(""));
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
    // One group is open, of the wire's own type, and in sight.
    expect(await bench.page.locator(".palette button.group[aria-expanded='true']").allInnerTexts()).toEqual(["Logic"]);
    expect(await bench.part("Inverter (NOT)").count()).toBe(1);
    expect(await bench.part("Resistor").count()).toBe(0);
    await Sight.picture(`${theme}-wire-in-hand`);
  });

  it("shows the converter at the end in two moves and takes it with a third", async () => {
    const before = await Sight.drawn();
    await bench.click(15, -2);
    await bench.page.locator("svg.canvas .offer").waitFor();
    expect(await Sight.hint()).toBe("Logic output (0 V, 5 V, 50 Ω)");
    const bar = bench.page.getByRole("toolbar", { name: "Converter offered" });
    expect(await bar.getByRole("button").count()).toBe(2);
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

  it("places and closes the offer by its buttons", async () => {
    const before = await Sight.drawn();
    const bar = bench.page.getByRole("toolbar", { name: "Converter offered" });
    await bench.click(3, 2);
    await bench.click(15, -2);
    await bar.getByRole("button", { name: "Close" }).click();
    expect(await bench.page.locator("svg.canvas .offer").count()).toBe(0);
    await bench.click(15, -2);
    await bar.getByRole("button", { name: "Place", exact: true }).click();
    await bar.waitFor({ state: "detached" });
    expect((await Sight.drawn()).parts.length).toBe(before.parts.length + 1);
    await bench.page.keyboard.press("Control+z");
    await bench.page.keyboard.press("Escape");
  });

  it("drops the wire in hand by the x of the filtered palette", async () => {
    await bench.click(3, 2);
    await bench.page.locator(".palette .joins").getByRole("button", { name: "Drop the wire" }).click();
    expect(await bench.page.locator(".palette .joins").count()).toBe(0);
    await bench.page.keyboard.press("Escape");
  });

  it("sets apart what a search finds that the wire cannot join, and takes the wire back for it", async () => {
    const before = await Sight.drawn();
    await bench.click(3, 2);
    await bench.click(8, 8);
    await bench.search.fill("constant");
    const apart = bench.page.getByRole("group", { name: "Not for this wire" });
    await apart.getByRole("button", { name: "Logic constant", exact: true }).waitFor();
    await Sight.picture(`${theme}-apart`);
    await apart.getByRole("button", { name: "Logic constant", exact: true }).click();
    expect(await bench.search.inputValue()).toBe("");
    expect(await bench.page.locator(".status .notice").innerText()).toContain("the wire was taken back");
    expect(await Sight.drawn()).toEqual(before);
    await bench.page.locator(".status .notice").click();
    await bench.page.keyboard.press("Escape");
  });

  it("takes Resistor by Enter for a digital wire, and offers the converter where it is put down", async () => {
    const before = await Sight.drawn();
    await bench.click(3, 2);
    await bench.page.keyboard.press("/");
    await bench.page.keyboard.type("resis");
    await Sight.picture(`${theme}-through`);
    await bench.page.keyboard.press("Enter");
    await bench.click(20, 9);
    await bench.page.locator("svg.canvas .offer").waitFor();
    await bench.page.keyboard.press("Enter");
    const after = await Sight.drawn();
    expect([...after.parts].sort()).toEqual([...before.parts, "resistor", "logic-output"].sort());
    await bench.page.keyboard.press("Control+z");
    expect(await Sight.drawn()).toEqual(before);
    await bench.page.keyboard.press("Escape");
  });

  it("stars a part by a key on it, and Tab passes the stars by", async () => {
    await bench.part("Inductor").focus();
    await bench.page.keyboard.press("*");
    await bench.page
      .getByRole("group", { name: "Favourites" })
      .getByRole("button", { name: "Inductor" })
      .first()
      .waitFor();
    await bench.part("Inductor").focus();
    await bench.page.keyboard.press("Tab");
    expect(await bench.page.evaluate(() => document.activeElement?.className)).toBe("part");
    await bench.part("Inductor").focus();
    await bench.page.keyboard.press("*");
    await bench.part("Inductor").blur();
  });

  it("keeps the marked part of a long search in sight", async () => {
    await bench.search.fill("voltage");
    for (let step = 0; step < 25; step += 1) {
      await bench.page.keyboard.press("ArrowDown");
    }
    const marked = await bench.page.locator(".palette .entry.marked").boundingBox();
    const list = await bench.page.locator(".palette-scroll").boundingBox();
    if (marked === null || list === null) {
      throw new Error("nothing is marked");
    }
    expect(marked.y).toBeGreaterThanOrEqual(list.y);
    expect(marked.y + marked.height).toBeLessThanOrEqual(list.y + list.height + 1);
    await bench.search.fill("");
    await bench.search.blur();
  });

  it("lays one part when it is taken by a key and put down by a click", async () => {
    const before = await Sight.drawn();
    await bench.part("Capacitor").focus();
    await bench.page.keyboard.press("Enter");
    await bench.click(24, 8);
    expect((await Sight.drawn()).parts.length).toBe(before.parts.length + 1);
    expect(await bench.page.locator(".status .notice").count()).toBe(0);
    await bench.page.keyboard.press("Escape");
    await bench.page.keyboard.press("Control+z");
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

  it("takes a part found by a param's name alone only when the arrows chose it", async () => {
    await bench.page.keyboard.press("/");
    await bench.page.keyboard.type("vth0");
    await Sight.picture(`${theme}-search`);
    expect(await bench.page.locator(".palette .entry.marked").count()).toBe(0);
    await bench.page.getByText("choose with the arrows").waitFor();
    await bench.page.keyboard.press("Enter");
    expect(await Sight.hint()).not.toContain("Click to place");
    expect(await bench.search.inputValue()).toBe("vth0");
    await bench.page.keyboard.press("ArrowDown");
    await bench.page.keyboard.press("Enter");
    expect(await Sight.hint()).toContain("Click to place");
    await bench.page.keyboard.press("Escape");
  });

  it("marks NMOS for `n mos` with the catalog the application serves", async () => {
    await bench.search.fill("n mos");
    expect(await bench.page.locator(".palette .entry.marked button.part").getAttribute("aria-label")).toBe("NMOS");
    await bench.search.fill("");
    await bench.search.blur();
  });

  it.each(["New", "Open", "Run"])("closes the %s dialog by Escape and leaves the wire in hand", async (name) => {
    await bench.click(3, 2);
    await bench.page.getByRole("button", { name, exact: true }).click();
    const dialog = bench.page.getByRole("dialog");
    // The keys are inside the dialog, as after a press of Tab.
    await dialog.getByRole("button", { name: "Close dialog" }).focus();
    await bench.page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
    expect(await Sight.hint()).toContain("Click to end or turn");
    await bench.page.keyboard.press("Escape");
    expect(await Sight.hint()).not.toContain("Click to end or turn");
    await bench.page.keyboard.press("Escape");
  });

  it("takes blanks alone for no search", async () => {
    await bench.search.fill("  ");
    expect(await bench.page.getByText("No part answers this.").count()).toBe(0);
    expect(await bench.page.locator(".palette button.group").first().isVisible()).toBe(true);
    await bench.search.fill("");
    await bench.search.blur();
  });

  it("says where a wire stays over another tool, a copy, and loses no part to one that does not join", async () => {
    const notice = bench.page.locator(".status .notice");
    const before = await Sight.drawn();
    await bench.click(3, 2);
    await bench.click(8, 8);
    await bench.page.keyboard.press("Control+v");
    await bench.page.keyboard.press("Escape");
    expect((await Sight.drawn()).wires).toBeGreaterThan(before.wires);
    await bench.page.keyboard.press("Control+z");
    expect(await Sight.drawn()).toEqual(before);
    await bench.click(3, 2);
    await bench.page.keyboard.press("/");
    await bench.page.keyboard.type("resis");
    await bench.page.keyboard.press("Enter");
    await bench.click(20, 9);
    await bench.page.locator("svg.canvas .offer").waitFor();
    await bench.page.keyboard.press("Escape");
    await bench.page.keyboard.press("/");
    await bench.page.keyboard.type("logic constant");
    await bench.page.keyboard.press("Enter");
    expect(await notice.innerText()).toBe("Logic constant does not join a digital wire.");
    expect([...(await Sight.drawn()).parts].sort()).toEqual([...before.parts, "resistor"].sort());
    await bench.page.keyboard.press("Escape");
    await bench.page.keyboard.press("Control+z");
    expect(await Sight.drawn()).toEqual(before);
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
    expect(await bench.part("NPN transistor").count()).toBe(1);
    await palette.getByRole("button", { name: "Logic", exact: true }).click();
    expect(await bench.part("NPN transistor").count()).toBe(0);
    expect(await bench.part("Inverter (NOT)").count()).toBe(1);
  });
});
