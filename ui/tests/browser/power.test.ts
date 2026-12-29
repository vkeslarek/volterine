/**
 * A motor on a half bridge drawn with a real pointer: the gate driver, the bridge and the motor's symbols joined by
 * their pins, what the bridge cannot do said beside it, and the speed and torque of the motor read with their units.
 */

import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { Bench } from "./Bench";

const bench = new Bench();

/** What the journey does and reads of the window. */
class Motor {
  public static async picture(name: string): Promise<void> {
    const folder = process.env["SHOTS"];
    if (folder !== undefined) {
      await bench.page.screenshot({ path: join(folder, `${name}.png`) });
    }
  }

  public static async wires(ends: readonly [[number, number], [number, number]][]): Promise<void> {
    await bench.page.keyboard.press("w");
    for (const [from, to] of ends) {
      await bench.click(...from);
      await bench.click(...to);
    }
    await bench.page.keyboard.press("Escape");
  }

  /** The words written on the symbol of the part `name`, but for its own name. */
  public static async drawn(name: string): Promise<string[]> {
    const words = await bench.page.locator(`svg.canvas g[data-name='${name}'] text:not(.name)`).allTextContents();
    return words.filter((word) => word !== name);
  }

  /** The properties of the part at a point of the sheet. */
  public static async told(x: number, y: number): Promise<string> {
    await bench.click(x, y);
    return bench.page.locator(".properties").innerText();
  }
}

beforeAll(async () => {
  await bench.start();
  await bench.open("light", 1440, 860);
  await bench.newProject("drive");
});

afterAll(async () => {
  await bench.stop();
});

describe("a motor on a half bridge", () => {
  it("is drawn, run and read", async () => {
    await bench.place("DC voltage", 0, 6);
    await bench.place("Logic constant", 0, 14);
    await bench.click(0, 14);
    await bench.page.locator(".properties").getByRole("combobox").first().selectOption("High");
    await bench.page.keyboard.press("Escape");
    await bench.place("Gate driver", 10, 14);
    await bench.place("Half bridge", 20, 8);
    await bench.place("DC motor", 32, 8);
    await bench.place("Constant", 40, 10, 2);
    await bench.click(40, 10);
    await bench.enter(bench.field("Value"), "0");
    await bench.page.keyboard.press("Escape");
    await bench.page.keyboard.press("g");
    await bench.click(0, 12);
    await bench.click(24, 12);
    await bench.click(28, 11);
    await bench.page.keyboard.press("Escape");
    await Motor.wires([
      [
        [0, 3],
        [24, 5],
      ],
      [
        [0, 9],
        [0, 12],
      ],
      [
        [3, 14],
        [6, 14],
      ],
      [
        [14, 12],
        [16, 6],
      ],
      [
        [14, 16],
        [16, 10],
      ],
      [
        [24, 8],
        [28, 6],
      ],
      [
        [24, 11],
        [24, 12],
      ],
      [
        [28, 10],
        [28, 11],
      ],
      [
        [36, 10],
        [37, 10],
      ],
    ]);
    // A constant is drawn with what it holds: the level as 0 or 1.
    expect(await Motor.drawn("U1")).toContain("1");
    expect(await Motor.drawn("B1")).toContain("0");
    expect(await Motor.drawn("B1")).not.toContain("1");
    expect(await Motor.told(20, 8)).toContain("Both switches of a leg on at once stop the run");
    await bench.page.keyboard.press("Escape");

    expect(await bench.run("Operating point")).toContain("Done");
    await bench.page.keyboard.press("Shift+F4");
    await bench.page.keyboard.press("f");
    await bench.page.keyboard.press("Escape");
    await bench.click(32, 8);
    const told = bench.page.locator(".properties");
    await expect.poll(() => told.innerText()).toMatch(/Speed[^\n]*\n?[^\n]*99\.\d+ rad\/s/);
    expect(await told.innerText()).toMatch(/Torque[\s\S]*N·m/);
    await Motor.picture("light-drive");
  });
});
