/** A buck stage drawn with a real pointer: a PWM, the converter offered from its pulses, the filter, and a run. */

import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { Bench } from "./Bench";

const bench = new Bench();

beforeAll(async () => {
  await bench.start();
  await bench.open("light", 1440, 860);
  await bench.newProject("buck");
});

afterAll(async () => {
  await bench.stop();
});

/** Draws from one point of the sheet to another. */
class Pointer {
  public static async wire(from: [number, number], to: [number, number]): Promise<void> {
    await bench.page.keyboard.press("w");
    await bench.click(...from);
    await bench.click(...to);
    await bench.page.keyboard.press("Escape");
  }
}

describe("a buck stage", () => {
  it("is drawn from a PWM through the converter offered, and runs", async () => {
    await bench.place("Constant", 0, 0);
    await bench.place("PWM", 10, 0);
    await Pointer.wire([3, 0], [6, 0]);
    await bench.place("Duty meter", 24, 10);
    await Pointer.wire([14, -1], [20, 10]);
    await bench.place("Inductor", 34, -1);
    await bench.page.keyboard.press("w");
    await bench.click(14, -1);
    await bench.click(31, -1);
    await bench.page.locator("svg.canvas .offer").waitFor();
    expect(await bench.page.locator(".hint-line").innerText()).toContain("Logic output");
    await bench.page.keyboard.press("Enter");
    await bench.page.keyboard.press("Escape");
    await bench.place("Capacitor", 37, 2, 1);
    await bench.place("Resistor", 43, 2, 1);
    await Pointer.wire([37, -1], [43, -1]);
    await bench.page.keyboard.press("g");
    await bench.click(37, 8);
    await bench.click(43, 8);
    await bench.page.keyboard.press("Escape");
    await Pointer.wire([37, 5], [37, 8]);
    await Pointer.wire([43, 5], [43, 8]);

    expect(await bench.run("Transient")).toMatch(/^Done/);
    const design = await bench.saved("buck");
    expect(design.components.map((each) => each.part).sort()).toEqual([
      "capacitor",
      "duty-meter",
      "inductor",
      "logic-output",
      "pwm",
      "resistor",
      "signal-constant",
    ]);
    const folder = process.env["SHOTS"];
    if (folder !== undefined) {
      await bench.page.screenshot({ path: join(folder, "buck.png") });
    }
  });
});
