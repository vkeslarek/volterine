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
    await bench.place("Resistor", 41, 2, 1);
    await Pointer.wire([37, -1], [41, -1]);
    await bench.page.keyboard.press("g");
    await bench.click(37, 8);
    await bench.click(41, 8);
    await bench.page.keyboard.press("Escape");
    await Pointer.wire([37, 5], [37, 8]);
    await Pointer.wire([41, 5], [41, 8]);

    await bench.click(0, 0);
    await bench.enter(bench.field("Value"), "0.4");
    await bench.page.keyboard.press("Escape");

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
    // The meter says where the run ended, and greys it once the drawing changes.
    const read = bench.page.locator("svg.canvas .sheet-value.meter");
    await read.waitFor();
    expect(await read.textContent()).toBe("40 %");
    expect(await read.getAttribute("class")).not.toContain("stale");

    const folder = process.env["SHOTS"];
    if (folder !== undefined) {
      await bench.page.screenshot({ path: join(folder, "buck.png") });
    }
    await bench.click(0, 0);
    await bench.enter(bench.field("Value"), "0.3");
    await bench.page.locator("svg.canvas .sheet-value.meter.stale").waitFor();
  });

  it("offers the DAC and the ADC, of the bus's width, where a voltage meets a bus", async () => {
    await bench.newProject("codes");
    await bench.place("Bus constant", 0, 0);
    await bench.place("Resistor", 14, 0);
    await bench.place("Number from a bus", 32, 0);
    // One side is not of the width a part starts with, so that the width is seen to be carried.
    await bench.click(0, 0);
    await bench.enter(bench.field("Bits"), "12");
    await bench.page.keyboard.press("Escape");
    const offered = async (from: [number, number], to: [number, number]): Promise<string> => {
      await bench.page.keyboard.press("w");
      await bench.click(...from);
      await bench.click(...to);
      await bench.page.locator("svg.canvas .offer").waitFor();
      const said = await bench.page.locator(".hint-line").innerText();
      await bench.page.keyboard.press("Enter");
      await bench.page.keyboard.press("Escape");
      return said;
    };
    expect(await offered([3, 0], [11, 0])).toContain("DAC");
    expect(await offered([17, 0], [28, 0])).toContain("ADC");
    const design = await bench.saved("codes");
    const bits = (part: string) => design.components.find((each) => each.part === part)?.params["bits"];
    expect([bits("dac"), bits("adc")]).toEqual(["12", bits("number-from-bus") ?? "8"]);
  });
});
