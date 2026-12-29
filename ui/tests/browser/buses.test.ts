/** A bus on the sheet with a real pointer: drawn, told from a wire, split and joined by the parts offered for it. */

import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { Bench } from "./Bench";

const bench = new Bench();

/** What the suite reads of the window. */
class Sight {
  /** Writes a picture of the window when `SHOTS` names a folder. */
  public static async picture(name: string): Promise<void> {
    const folder = process.env["SHOTS"];
    if (folder !== undefined) {
      await bench.page.screenshot({ path: join(folder, `${name}.png`) });
    }
  }

  /** The widths written on the sheet's buses. */
  public static async widths(): Promise<string[]> {
    return (await bench.page.locator("svg.canvas .bus-width").allTextContents()).sort();
  }

  /** The parts of the saved drawing. */
  public static parts(): Promise<string[]> {
    return bench.saved("buses").then((design) => design.components.map((each) => each.part));
  }

  /** The middle of the first part of a kind, in grid steps. */
  public static async middle(part: string): Promise<readonly [number, number]> {
    const design = await bench.saved("buses");
    return design.components.find((each) => each.part === part)?.at ?? [0, 0];
  }

  /** Draws from one terminal to another. */
  public static async wire(from: [number, number], to: [number, number]): Promise<void> {
    await bench.click(...from);
    await bench.click(...to);
  }

  /** The bits and groups a part of the saved drawing has. */
  public static async shaped(part: string): Promise<string> {
    const design = await bench.saved("buses");
    const found = design.components.find((each) => each.part === part);
    return `${found?.params["bits"] ?? ""}: ${found?.params["groups"] ?? ""}`;
  }
}

describe("a bus", () => {
  beforeAll(async () => {
    await bench.start();
    await bench.open("light", 1440, 860);
    await bench.newProject("buses");
  });

  afterAll(async () => {
    await bench.stop();
  });

  it("is drawn from a counter to one wire through the splitter offered, set to its width", async () => {
    await bench.place("Counter", 0, 0);
    await bench.place("Buffer", 18, -1);
    await Sight.wire([4, -1], [15, -1]);
    await bench.page.locator("svg.canvas .offer").waitFor();
    expect(await bench.page.locator(".hint-line").innerText()).toContain("Bus splitter");
    await bench.page.keyboard.press("Enter");
    expect(await Sight.parts()).toEqual(["counter", "buffer", "bus-splitter"]);
    expect(await Sight.shaped("bus-splitter")).toBe("4: 1,1,1,1");
    expect(await Sight.widths()).toEqual(["4"]);
    await Sight.picture("bus-split");
  });

  it("is joined from one wire through the joiner offered, and a splitter is opened by its buttons", async () => {
    await bench.place("Logic constant", 0, 14);
    await bench.place("Register", 22, 14);
    await Sight.wire([3, 14], [18, 11]);
    await bench.page.locator("svg.canvas .offer").waitFor();
    await bench.page.keyboard.press("Enter");
    expect(await Sight.shaped("bus-joiner")).toBe("8: 1,1,1,1,1,1,1,1");
    expect(await Sight.widths()).toEqual(["4", "8"]);
    await bench.place("Bus splitter", 36, 4);
    await bench.click(36, 4);
    await bench.page.locator(".properties").getByRole("radio", { name: "Halves" }).click();
    await Sight.picture("bus-joined");
    const design = await bench.saved("buses");
    expect(design.components.at(-1)?.params["groups"]).toBe("4,4");
    await bench.enter(bench.field("Bits"), "16");
    expect((await bench.saved("buses")).components.at(-1)?.params["groups"]).toBe("8,8");
    // What the generator writes over is not offered.
    expect(await bench.page.locator(".properties").getByText("All parameters").count()).toBe(0);
    // A second input of the joiner is wired, one that halves would take away.
    await bench.page.keyboard.press("Escape");
    await Sight.wire([3, 14], [11, 15]);
    await bench.click(...(await Sight.middle("bus-joiner")));
    await bench.page.locator(".properties").getByRole("radio", { name: "Halves" }).click();
    expect(await bench.page.locator(".properties em").innerText()).toContain("is connected");
    await bench.place("Register", 0, 28);
    // With nothing chosen the problems are listed where the properties are.
    await bench.page.keyboard.press("Escape");
    await bench.page.getByRole("button", { name: /^Place Bus constant on U8\.d$/ }).click();
    const offered = await bench.saved("buses");
    expect(offered.components.at(-1)).toMatchObject({ part: "bus-constant", params: { bits: "8" } });
  });
});
