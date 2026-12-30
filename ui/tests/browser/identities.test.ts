//! A `design.json` edited by hand that gives two elements one identity: no curve and no value of one element is shown
//! under another, and a new run shows each its own. With the frictions of the second verdict, with a real pointer.

import { readFileSync, truncateSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { Bench } from "./Bench";

const bench = new Bench();

/** An element of a `design.json` as it is written. */
type Element = Record<string, unknown> & { id?: string; name: string };

/** The parts of a `design.json` these tests change. */
interface Drawing extends Record<string, unknown> {
  components: Element[];
  probes: Element[];
}

/** 5 V over two resistors in parallel, 1 kΩ and 2 kΩ, with the current of each and the voltage. */
class Parallel {
  private static resistor(name: string, at: number, r: string): Element {
    return { name, part: "resistor", model: "Resistor", at: [8, at], turn: 0, mirror: false, params: { r } };
  }

  public static async made(project: string): Promise<void> {
    // Nothing is saved from the window here: a save under way would land over the file written below.
    await bench.newProject(project);
    const source = {
      name: "V1",
      part: "voltage-dc",
      model: "VoltageSource",
      at: [0, 6],
      turn: 1,
      mirror: false,
      params: { dc: "5" },
    };
    const design = Parallel.read(project);
    design.components = [source, Parallel.resistor("R2", 0, "1k"), Parallel.resistor("R3", 6, "2k")];
    design["wires"] = [
      [0, 0, 0, 3],
      [0, 0, 5, 0],
      [5, 0, 5, 6],
      [11, 0, 11, 12],
      [0, 12, 11, 12],
      [0, 9, 0, 12],
    ];
    design["grounds"] = [[0, 12]];
    design.probes = [
      { name: "i2", measures: "current", terminal: "R2.p" },
      { name: "i3", measures: "current", terminal: "R3.p" },
      { name: "across", measures: "voltage", at: [0, 0] },
    ];
    Parallel.write(project, design);
  }

  public static read(project: string): Drawing {
    const drawing: unknown = JSON.parse(readFileSync(join(bench.folder, project, "design.json"), "utf8"));
    if (!Parallel.isDrawing(drawing)) {
      throw new Error(`${project} holds no drawing`);
    }
    return drawing;
  }

  private static isDrawing(value: unknown): value is Drawing {
    return typeof value === "object" && value !== null && "components" in value && "probes" in value;
  }

  public static write(project: string, design: Drawing): void {
    writeFileSync(join(bench.folder, project, "design.json"), JSON.stringify(design));
  }

  public static async open(project: string): Promise<void> {
    await bench.open();
    await bench.page.getByRole("button", { name: "Open", exact: true }).click();
    await bench.page.getByRole("textbox", { name: "Folder" }).fill(join(bench.folder, project));
    await bench.page.getByRole("dialog").getByRole("button", { name: "Open", exact: true }).click();
    await bench.page.getByRole("dialog").waitFor({ state: "detached" });
    await bench.page.getByRole("tab", { name: project }).waitFor();
  }

  public static legend(): Promise<string[]> {
    return bench.results.locator(".legend li span:not(.swatch), .legend li em").allInnerTexts();
  }

  public static async readings(): Promise<string> {
    return (await bench.results.locator(".readings tbody").innerText()).replace(/\s+/g, " ");
  }
}

describe("identities taken twice", () => {
  beforeAll(async () => {
    await bench.start();
  });
  afterAll(async () => {
    await bench.stop();
  });
  beforeEach(async () => {
    await bench.open();
  });

  it("shows the current of one part under no other, whichever comes first in the file", async () => {
    await Parallel.made("twins");
    await Parallel.open("twins");
    expect(await bench.run("Transient")).toContain("Done");
    await expect.poll(() => Parallel.legend()).toEqual(["across", "i2", "i3"]);
    // The run recorded each part under its name; the file now gives R3 the identity of R2.
    const design = Parallel.read("twins");
    const parts = design.components;
    const second = parts.find((part) => part.name === "R2");
    const third = parts.find((part) => part.name === "R3");
    if (second === undefined || third === undefined) {
      throw new Error("the resistors are not in the file");
    }
    second.id = "R2";
    third.id = "R2";
    design.components = [third, second, ...parts.filter((part) => part !== second && part !== third)];
    Parallel.write("twins", design);
    await Parallel.open("twins");
    await expect
      .poll(() => Parallel.legend())
      .toEqual(["across", "i2", "not in this result", "i3", "not in this result"]);
    await bench.page.keyboard.press("Control+Enter");
    await expect.poll(() => Parallel.legend(), { timeout: 200_000 }).toEqual(["across", "i2", "i3"]);
    expect(await bench.run("Operating point")).toContain("Done");
    await expect.poll(() => Parallel.readings()).toContain("i2 5 mA");
    expect(await Parallel.readings()).toContain("i3 2.5 mA");
  });

  it("reads volts as volts when every probe has one identity, and the next save parts them", async () => {
    await Parallel.made("probes");
    const design = Parallel.read("probes");
    for (const probe of design.probes) {
      probe.id = "same";
    }
    Parallel.write("probes", design);
    await Parallel.open("probes");
    expect(await bench.run("Operating point")).toContain("Done");
    await expect.poll(() => Parallel.readings()).toContain("across 5 V");
    expect(await Parallel.readings()).toContain("i3 2.5 mA");
    await bench.page.keyboard.press("Control+s");
    const apart = () => new Set(Parallel.read("probes").probes.map((probe) => probe.id ?? "same")).size;
    await expect.poll(apart).toBe(3);
  });

  it("keeps the curves on their probes when an earlier result knew them by other identities", async () => {
    await Parallel.made("followed");
    await Parallel.open("followed");
    expect(await bench.run("Transient")).toContain("Done");
    await expect.poll(() => Parallel.legend()).toEqual(["across", "i2", "i3"]);
    const design = Parallel.read("followed");
    for (const probe of design.probes) {
      probe.id = "same";
    }
    Parallel.write("followed", design);
    await Parallel.open("followed");
    await expect.poll(() => Parallel.legend()).toEqual(["across", "i2", "i3"]);
    expect(await bench.run("Transient")).toContain("Done");
    await expect.poll(() => Parallel.legend()).toEqual(["across", "i2", "i3"]);
  });

  it("orders names by their numbers in the list, as the table does", async () => {
    await Parallel.made("ordered");
    const design = Parallel.read("ordered");
    const [first, second, third] = design.probes;
    Object.assign(first ?? {}, { name: "z10" });
    Object.assign(second ?? {}, { name: "z2" });
    Object.assign(third ?? {}, { name: "z1" });
    Parallel.write("ordered", design);
    await Parallel.open("ordered");
    expect(await bench.run("Operating point")).toContain("Done");
    await expect.poll(() => Parallel.readings()).toMatch(/z1 .*z2 .*z10 /);
    expect(await bench.run("Transient")).toContain("Done");
    await expect
      .poll(async () => (await bench.results.locator(".signals button .name").allInnerTexts()).slice(0, 3))
      .toEqual(["z1", "z2", "z10"]);
  });

  it("keeps both cursors in the readout beside a long name, and tells the whole name on hover", async () => {
    const long = "the_output_of_the_stage";
    await Parallel.made("long");
    const design = Parallel.read("long");
    Object.assign(design.probes[2] ?? {}, { name: long });
    Parallel.write("long", design);
    await Parallel.open("long");
    expect(await bench.run("Transient")).toContain("Done");
    const box = await bench.results.getByRole("application", { name: "Plot" }).boundingBox();
    for (const [key, across] of [
      ["a", 0.3],
      ["b", 0.6],
    ] as const) {
      await bench.page.mouse.move((box?.x ?? 0) + across * (box?.width ?? 0), (box?.y ?? 0) + 40);
      await bench.page.keyboard.press(key);
    }
    const readout = bench.results.locator(".readout");
    await expect.poll(() => readout.locator("tbody tr").count()).toBe(3);
    expect(await readout.evaluate((each) => each.scrollWidth <= each.clientWidth)).toBe(true);
    expect(await readout.getByTitle(long).count()).toBe(1);
  });

  it("says no count of points of a result that is gone", async () => {
    await Parallel.made("gone");
    await Parallel.open("gone");
    expect(await bench.run("Transient")).toContain("Done");
    truncateSync(join(bench.folder, "gone", "target", "results", "transient-1", "x.index.f64"), 0);
    await Parallel.open("gone");
    await bench.results.getByRole("alert").waitFor();
    expect(await bench.results.locator(".results-about").innerText()).not.toContain("points");
  });
});
