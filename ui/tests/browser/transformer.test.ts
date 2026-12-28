//! A half-bridge on a transformer, drawn from the palette with a real pointer and run; and the port placed, turned and
//! flipped, numbered as placed.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { Bench } from "./Bench";

const bench = new Bench();

/** What these tests draw. */
class HalfBridge {
  /** A part selected by a click, with the fields of `values` typed. */
  public static async set(x: number, y: number, values: Readonly<Record<string, string>>): Promise<void> {
    await bench.click(x, y);
    for (const [field, value] of Object.entries(values)) {
      await bench.enter(bench.field(field), value);
    }
    await bench.click(30, -6);
  }

  /** Clicks a wire from one point to another. */
  public static async wires(paths: readonly (readonly [number, number, number, number])[]): Promise<void> {
    await bench.page.keyboard.press("w");
    for (const [fromX, fromY, toX, toY] of paths) {
      await bench.click(fromX, fromY);
      await bench.click(toX, toY);
    }
    await bench.page.keyboard.press("Escape");
  }

  /** The supply, the two switches and their gate drives, the two capacitors, the transformer and its load. */
  public static async parts(): Promise<void> {
    await bench.place("DC voltage", 0, 10);
    await bench.place("N power MOSFET", 20, 4);
    await bench.place("N power MOSFET", 20, 14);
    await bench.place("Pulse voltage", 14, 7);
    await bench.place("Pulse voltage", 14, 17);
    await bench.place("Capacitor", 7, 4, 1);
    await bench.place("Capacitor", 7, 14, 1);
    await bench.place("Transformer", 31, 9);
    await bench.place("Resistor", 38, 9, 1);
  }

  /** The wires, the grounds and the label of the middle of the capacitors. */
  public static async joined(): Promise<void> {
    await HalfBridge.wires([
      [0, 7, 22, 1],
      [22, 7, 22, 11],
      [22, 1, 7, 1],
      [18, 4, 14, 4],
      [14, 10, 22, 9],
      [22, 9, 28, 7],
      [18, 14, 14, 14],
      [34, 7, 38, 6],
      [34, 11, 38, 12],
      [7, 7, 7, 11],
    ]);
    await bench.page.keyboard.press("g");
    for (const [x, y] of [
      [0, 13],
      [14, 20],
      [22, 17],
      [7, 17],
      [38, 12],
    ] as const) {
      await bench.click(x, y);
    }
    await bench.page.keyboard.press("Escape");
    for (const [x, y] of [
      [28, 11],
      [7, 9],
    ] as const) {
      await bench.page.keyboard.press("l");
      await bench.click(x, y);
      await bench.page.keyboard.type("centre");
      await bench.page.keyboard.press("Enter");
      await bench.page.keyboard.press("Escape");
    }
  }

  /** The values of the sources, the switches, the capacitors, the transformer and the load. */
  public static async values(): Promise<void> {
    await HalfBridge.set(0, 10, { "DC voltage (V)": "24" });
    const pulse = {
      "Pulsed value (V)": "12",
      "Pulse width (s)": "4.5u",
      "Period (s)": "10u",
      "Rise time (s)": "100n",
      "Fall time (s)": "100n",
    };
    await HalfBridge.set(14, 7, pulse);
    await HalfBridge.set(14, 17, { ...pulse, "Delay (s)": "5u" });
    for (const y of [4, 14]) {
      await HalfBridge.set(7, y, { "Capacitance (F)": "10u" });
    }
    await HalfBridge.set(31, 9, { "Turns ratio, primary to secondary": "2" });
    await HalfBridge.set(38, 9, { "Resistance (Ω)": "10" });
  }
}

describe("transformers and ports", () => {
  beforeAll(async () => {
    await bench.start();
  });
  afterAll(async () => {
    await bench.stop();
  });
  afterEach(async (context) => {
    if (context.task.result?.state === "fail") {
      const name = context.task.name.slice(0, 30).replaceAll(" ", "-");
      await bench.page.screenshot({ path: join(tmpdir(), `volterine-fail-${name}.png`) });
    }
  });
  beforeEach(async () => {
    await bench.open("light", 1500, 900);
  });

  it("draws a half-bridge on a transformer from the palette and runs it", async () => {
    await bench.newProject("halfbridge");
    await bench.unfold();
    await HalfBridge.parts();
    await HalfBridge.joined();
    await HalfBridge.values();
    expect(await bench.page.locator('g[data-name="T1"] text.value').allTextContents()).toEqual(["2:1", "10 mH"]);
    await bench.click(31, 9);
    expect(await bench.page.getByText("The core does not saturate").count()).toBe(1);
    await bench.click(30, -6);
    await bench.page.keyboard.press("p");
    await bench.click(36, 6);
    await bench.page.keyboard.press("Escape");
    const design = await bench.saved("halfbridge");
    expect(design.components.map((each) => each.part)).toContain("transformer");
    const source = readFileSync(join(bench.folder, "halfbridge", "src", "lib.msl"), "utf8");
    expect(source).toContain("mod transformer;");
    await bench.page.keyboard.press("F5");
    await bench.page.getByRole("radio", { name: "Transient" }).click();
    await bench.enter(bench.page.getByRole("dialog").getByLabel("stop time (s)"), "100u");
    await bench.page.getByRole("dialog").getByRole("button", { name: "Run", exact: true }).click();
    expect(await bench.ended()).toContain("Done");
  });

  it("numbers the ports as placed, and they turn and flip", async () => {
    await bench.newProject("ports");
    await bench.unfold();
    await bench.place("Port (S parameters)", 6, 4);
    await bench.place("Port (S parameters)", 16, 4, 1);
    await bench.place("Port (S parameters)", 26, 4, 2);
    await bench.click(26, 4);
    await bench.page.keyboard.press("y");
    await bench.click(30, -6);
    const design = await bench.saved("ports");
    expect(design.components.map((each) => each.params["number"])).toEqual(["1", "2", "3"]);
    expect(design.components.map((each) => each.turn)).toEqual([0, 1, 2]);
    const captions = await bench.page.locator("g.placed text.value").allTextContents();
    expect(captions).toEqual(["#1 50 Ω", "#2 50 Ω", "#3 50 Ω"]);
  });
});
