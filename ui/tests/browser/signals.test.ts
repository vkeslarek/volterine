/**
 * A loop of blocks drawn with a real pointer: signal wires and terminals in both themes, the signs of a sum, the
 * converter offered from a digital output, and the drawing saved and opened again.
 */

import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { Bench } from "./Bench";

const bench = new Bench();

/** What the journey reads of the window. */
class Sight {
  public static async picture(name: string): Promise<void> {
    const folder = process.env["SHOTS"];
    if (folder !== undefined) {
      await bench.page.screenshot({ path: join(folder, `${name}.png`) });
    }
  }

  public static async drawn(): Promise<{ parts: string[]; wires: number; signs: string | undefined }> {
    const design = await bench.saved("blocks");
    const sum = design.components.find((each) => each.part === "sum");
    const parts = design.components.map((each) => each.part);
    return { parts, wires: design.wires.length, signs: sum?.params["signs"] };
  }

  public static async wire(from: [number, number], to: [number, number]): Promise<void> {
    await bench.page.keyboard.press("w");
    await bench.click(...from);
    await bench.click(...to);
    await bench.page.keyboard.press("Escape");
  }
}

beforeAll(async () => {
  await bench.start();
  await bench.open("light", 1440, 860);
  await bench.newProject("blocks");
});

afterAll(async () => {
  await bench.stop();
});

describe("a loop of blocks", () => {
  it("is drawn, signed, given a converter, saved and opened again", async () => {
    await bench.place("Step", 0, 0);
    await bench.place("Sum", 12, 0);
    await bench.place("Integrator", 24, 0);
    await Sight.wire([3, 0], [9, -1]);
    await Sight.wire([15, 0], [21, 0]);
    await Sight.wire([27, 0], [9, 1]);
    const triangles = bench.page.locator("svg.canvas path.mark.connected");
    expect(await triangles.count()).toBe(6);
    const green = await bench.page
      .locator("svg.canvas path.mark.connected")
      .first()
      .evaluate((mark) => getComputedStyle(mark).fill);
    expect(green).toBe("rgb(47, 122, 52)");
    expect((await Sight.drawn()).wires).toBeGreaterThanOrEqual(3);

    // The signs are buttons: one more input, turned to taken away, and back by Undo.
    await bench.click(12, 0);
    await bench.page.locator(".properties").getByRole("button", { name: "One input more" }).click();
    await bench.page.locator(".properties").getByRole("button", { name: "Input 3 is added" }).click();
    expect((await Sight.drawn()).signs).toBe("+--");
    await bench.page.keyboard.press("Control+z");
    await bench.page.keyboard.press("Control+z");
    expect((await Sight.drawn()).signs).toBe("+-");
    await bench.page.keyboard.press("Escape");

    await bench.place("Inverter (NOT)", 0, 12);
    await bench.place("Gain", 14, 12);
    await bench.page.keyboard.press("w");
    await bench.click(3, 12);
    await bench.click(11, 12);
    await bench.page.locator("svg.canvas .offer").waitFor();
    expect(await bench.page.locator(".hint-line").innerText()).toContain("Logic output");
    await bench.page.keyboard.press("Enter");
    await bench.page.keyboard.press("Escape");
    const before = await Sight.drawn();
    expect(before.parts).toContain("logic-output");
    await Sight.picture("light-loop");

    await bench.open("dark", 1440, 860);
    await bench.page.getByRole("button", { name: "Open", exact: true }).click();
    await bench.page.getByRole("textbox", { name: "Folder" }).fill(join(bench.folder, "blocks"));
    await bench.page.getByRole("dialog").getByRole("button", { name: "Open", exact: true }).click();
    await bench.page.getByRole("dialog").waitFor({ state: "detached" });
    await bench.page.locator("svg.canvas path.mark.connected").first().waitFor();
    const light = await bench.page
      .locator("svg.canvas path.mark.connected")
      .first()
      .evaluate((mark) => getComputedStyle(mark).fill);
    expect(light).toBe("rgb(134, 196, 135)");
    expect(await Sight.drawn()).toEqual(before);
    await Sight.picture("dark-loop");
  });
});
