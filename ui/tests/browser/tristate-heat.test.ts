/** A shared wire and a thermal wire drawn with the pointer: how they look, and what a run says on them. */

import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { Bench } from "./Bench";

const bench = new Bench();

/** The steps of the journey. */
class Journey {
  /** A wire through the points given. */
  public static async wire(...points: [number, number][]): Promise<void> {
    await bench.page.keyboard.press("w");
    for (const point of points) {
      await bench.click(...point);
    }
    await bench.page.keyboard.press("Escape");
  }

  /** The values written on the sheet. */
  public static values(): Promise<string[]> {
    return bench.page.locator("svg.canvas .sheet-value").allTextContents();
  }
}

beforeAll(async () => {
  await bench.start();
  await bench.open();
  await bench.newProject("shared_heat");
});

afterAll(() => bench.stop());

describe("shared and thermal wires", () => {
  it("draws both, runs them and says what nothing drives and how hot a place is", async () => {
    await bench.place("Logic constant", 0, 0);
    await bench.place("Logic constant", 0, 4);
    await bench.place("Tri-state output", 10, 0);
    await bench.place("Reader", 20, 0);
    await Journey.wire([3, 0], [7, 0]);
    await Journey.wire([3, 4], [10, 4], [10, 3]);
    await Journey.wire([13, 0], [17, 0]);
    await bench.place("Constant", 0, 12);
    await bench.place("Heat source", 10, 12);
    await bench.place("Thermal resistance", 20, 12);
    await bench.place("Ambient", 28, 14);
    await Journey.wire([3, 12], [7, 12]);
    await Journey.wire([13, 12], [17, 12]);
    await Journey.wire([23, 12], [28, 12]);
    // Drawn from the shared wire to a digital input, the Reader is offered: the value goes to that input.
    await bench.place("Buffer", 20, 6);
    await bench.page.keyboard.press("w");
    await bench.click(13, 0);
    await bench.click(17, 6);
    await bench.page.locator("svg.canvas .offer").waitFor();
    expect(await bench.page.locator(".hint-line").innerText()).toContain("Reader");
    await bench.page.keyboard.press("Escape");
    // The wire and the buffer are taken away again: nothing drives the buffer otherwise.
    while ((await bench.page.locator("svg.canvas").textContent())?.includes("U5") === true) {
      await bench.page.keyboard.press("Control+z");
    }
    // The shared wire is two lines, the thermal ones have their colour and their diamonds.
    expect(await bench.page.locator("svg.canvas path.wire-core").count()).toBe(1);
    expect(await bench.page.locator("svg.canvas .mark.connected[d^='M0 -']").count()).toBeGreaterThan(0);

    expect(await bench.run("Operating point")).toContain("Done");
    await bench.page.getByRole("radio", { name: "V", exact: true }).click();
    // 1 W through 10 K/W over 27 °C, and a wire that its one output lets go.
    await expect.poll(() => Journey.values()).toEqual(expect.arrayContaining(["Z", "37 °C", "27 °C"]));
    await expect.poll(() => bench.results.innerText()).toContain("nothing drives it");
    const folder = process.env["SHOTS"];
    if (folder !== undefined) {
      await bench.page.screenshot({ path: join(folder, "shared.png") });
    }
  });
});
