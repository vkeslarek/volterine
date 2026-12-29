//! The operating point on the sheet and in Properties, on the whole application with a real pointer: the switch, values
//! against hand-worked ones, greying, failure, hover when small, two projects, and a drag of two hundred parts.

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { Json } from "../../src/model/Json";
import { Bench } from "./Bench";

const bench = new Bench();

/** The values of a part's model are read by a run of their own, which compiles the first time. */
const MODEL_VALUES = { timeout: 90_000 };

/** Drawings written into a project's file, and what the sheet says of them. */
class Sheets {
  private static part(name: string, part: string, model: string, at: [number, number], params: object, turn = 1) {
    return { id: `id${name}`, name, part, model, at, turn, mirror: false, params };
  }

  private static resistor(name: string, at: [number, number], r: string) {
    return Sheets.part(name, "resistor", "Resistor", at, { r });
  }

  /** `dc` volts over 3 kΩ and 2 kΩ in series. */
  public static divider(dc: string): object {
    return {
      components: [
        Sheets.part("V1", "voltage-dc", "VoltageSource", [0, 6], { dc }),
        Sheets.resistor("R1", [10, 3], "3k"),
        Sheets.resistor("R2", [10, 11], "2k"),
      ],
      wires: [
        [0, 0, 0, 3],
        [0, 0, 10, 0],
        [10, 6, 10, 8],
        [0, 9, 0, 14],
        [0, 14, 10, 14],
      ],
      grounds: [[0, 14]],
    };
  }

  /** An NPN with 470 kΩ from 5 V to its base and 1 kΩ to its collector. */
  public static transistor(): object {
    return {
      components: [
        Sheets.part("V1", "voltage-dc", "VoltageSource", [0, 6], { dc: "5" }),
        Sheets.resistor("R1", [4, 4], "470k"),
        Sheets.resistor("R2", [10, 2], "1k"),
        Sheets.part("Q1", "npn", "Bjt", [8, 8], {}, 0),
      ],
      wires: [
        [0, -1, 0, 3],
        [0, -1, 10, -1],
        [4, -1, 4, 1],
        [4, 7, 4, 8],
        [4, 8, 6, 8],
        [0, 9, 0, 14],
        [0, 14, 10, 14],
        [10, 11, 10, 14],
      ],
      grounds: [[0, 14]],
    };
  }

  /** A source over `stages` of a resistor along and a resistor to ground. */
  public static ladder(stages: number): object {
    const components = [Sheets.part("V1", "voltage-dc", "VoltageSource", [-6, 6], { dc: "10" })];
    const wires = [
      [-6, 0, -6, 3],
      [-6, 0, 0, 0],
    ];
    const grounds = [[-6, 9]];
    for (let stage = 0; stage < stages; stage += 1) {
      const [column, row] = [(stage % 10) * 12, 0];
      const down = Math.floor(stage / 10) * 16 + row;
      components.push({ ...Sheets.resistor(`A${String(stage)}`, [column + 6, down], "100"), turn: 0 });
      components.push(Sheets.resistor(`B${String(stage)}`, [column + 12, down + 6], "10k"));
      wires.push([column, down, column + 3, down], [column + 9, down, column + 12, down]);
      wires.push([column + 12, down, column + 12, down + 3]);
      grounds.push([column + 12, down + 9]);
      if (stage % 10 === 0 && stage > 0) {
        wires.push([column, down - 16, column, down]);
      }
    }
    return { components, wires, grounds };
  }

  public static write(project: string, changes: object): void {
    const file = join(bench.folder, project, "design.json");
    const held = new Json(JSON.parse(readFileSync(file, "utf8"))).object();
    writeFileSync(file, JSON.stringify({ ...held, ...changes }));
  }

  public static async open(project: string): Promise<void> {
    await bench.page.getByRole("button", { name: "Open", exact: true }).click();
    await bench.page.getByRole("textbox", { name: "Folder" }).fill(join(bench.folder, project));
    await bench.page.getByRole("dialog").getByRole("button", { name: "Open", exact: true }).click();
    await bench.page.getByRole("dialog").waitFor({ state: "detached" });
    await bench.page.getByRole("tab", { name: project }).waitFor();
  }

  public static async made(project: string, design: object): Promise<void> {
    await bench.newProject(project);
    await bench.page.getByRole("button", { name: `Close ${project}` }).click();
    Sheets.write(project, design);
    await Sheets.open(project);
  }

  /** Runs the operating point and puts the results area away. */
  public static async solved(): Promise<string> {
    const state = await bench.run("Operating point");
    await bench.page.keyboard.press("Shift+F4");
    await bench.page.keyboard.press("f");
    return state;
  }

  public static async show(choice: "Off" | "V" | "V I"): Promise<void> {
    await bench.page.getByRole("radio", { name: choice, exact: true }).click();
  }

  /** The values written on the sheet. */
  public static async written(): Promise<string[]> {
    const texts = await bench.page.locator("svg.canvas .sheet-value").allTextContents();
    return texts.sort();
  }

  public static note(): Promise<string[]> {
    return bench.page.locator(".values-note").allInnerTexts();
  }

  public static greyed(): Promise<number> {
    return bench.page.locator("svg.canvas .sheet-values.stale").count();
  }

  /** The milliseconds of one step of a drag of the part at a grid point. */
  public static async drag(x: number, y: number): Promise<number> {
    await bench.move(x, y);
    await bench.page.mouse.down();
    const started = performance.now();
    for (let step = 1; step <= 20; step += 1) {
      await bench.move(x, y - step);
      await bench.page.evaluate(() => new Promise((done) => requestAnimationFrame(done)));
    }
    const each = (performance.now() - started) / 20;
    await bench.page.mouse.up();
    await bench.page.keyboard.press("Control+z");
    return each;
  }
}

describe("the operating point on the sheet", () => {
  beforeAll(async () => {
    await bench.start();
  });
  afterAll(async () => {
    await bench.stop();
  });
  beforeEach(async () => {
    await bench.open();
  });

  it("is off at first, writes voltages or voltages and currents, and remembers the switch", async () => {
    await Sheets.made("divider", Sheets.divider("10"));
    expect(await bench.page.getByRole("radio", { name: "Off" }).getAttribute("aria-checked")).toBe("true");
    expect(await Sheets.solved()).toContain("Done");
    expect(await Sheets.written()).toEqual([]);
    await Sheets.show("V");
    await expect.poll(() => Sheets.written()).toEqual(["10 V", "4 V"]);
    await Sheets.show("V I");
    await expect.poll(() => Sheets.written()).toEqual(["10 V", "4 V", "↑ 2 mA", "↓ 2 mA", "↓ 2 mA"]);
    await bench.page.reload();
    await bench.part("Resistor").waitFor();
    expect(await bench.page.getByRole("radio", { name: "V I" }).count()).toBe(1);
    await Sheets.open("divider");
    expect(await bench.page.getByRole("radio", { name: "V I" }).getAttribute("aria-checked")).toBe("true");
    await expect.poll(() => Sheets.written()).toContain("4 V");
    await Sheets.show("Off");
    await expect.poll(() => Sheets.written()).toEqual([]);
    expect(await Sheets.note()).toEqual([]);
  });

  it("keeps the values over a rename, greys them when the circuit changes and lets undo take that back", async () => {
    await Sheets.made("changed", Sheets.divider("10"));
    await Sheets.show("V I");
    await expect.poll(() => Sheets.note()).toEqual([expect.stringContaining("No operating point yet")]);
    await Sheets.solved();
    const panel = bench.page.locator(".device");
    await bench.click(10, 3);
    await expect.poll(() => panel.innerText()).toMatch(/Current\s+↓ 2 mA/);
    // The model's values are read once the part is looked at.
    await expect.poll(() => panel.innerText(), MODEL_VALUES).toMatch(/Voltage across\s+6 V[\s\S]*Power\s+12 mW/);
    expect(await Sheets.greyed()).toBe(0);
    await bench.enter(bench.field("Resistance (Ω)"), "8k");
    await expect.poll(() => Sheets.greyed()).toBe(1);
    expect(await Sheets.note()).toEqual([expect.stringContaining("Changed since")]);
    expect(await panel.innerText()).toContain("From before the last change.");
    // By the button: in a field, Ctrl+Z takes back the typing.
    await bench.page.getByRole("button", { name: "Undo (Ctrl+Z)" }).click();
    await expect.poll(() => Sheets.greyed()).toBe(0);
    expect(await Sheets.note()).toEqual([]);
    // A rename changes the circuit that is written, and keeps every value on its net and part.
    await bench.click(10, 3);
    await bench.enter(bench.field("Name"), "Rtop");
    await expect.poll(() => Sheets.greyed()).toBe(1);
    expect(await Sheets.written()).toEqual(["10 V", "4 V", "↑ 2 mA", "↓ 2 mA", "↓ 2 mA"]);
    expect(await panel.innerText()).toMatch(/Current\s+↓ 2 mA/);
  });

  it("shows none after a failure, and says so", async () => {
    await Sheets.made("failing", Sheets.divider("10"));
    await Sheets.show("V I");
    await Sheets.solved();
    await expect.poll(() => Sheets.written()).toContain("4 V");
    await bench.click(10, 3);
    await bench.enter(bench.field("Resistance (Ω)"), "1q");
    expect(await bench.run("Operating point")).toContain("Failed");
    await expect.poll(() => Sheets.written()).toEqual([]);
    expect(await Sheets.note()).toEqual([expect.stringContaining("failed")]);
    expect(await bench.page.locator(".device").count()).toBe(0);
  });

  it("tells a value on hover when the sheet is too small to write it", async () => {
    await Sheets.made("small", Sheets.divider("10"));
    await Sheets.show("V I");
    await Sheets.solved();
    await expect.poll(() => Sheets.written()).toContain("4 V");
    await bench.move(5, 7);
    for (let step = 0; step < 10; step += 1) {
      await bench.page.mouse.wheel(0, 300);
    }
    await expect.poll(() => Sheets.written()).toEqual([]);
    await bench.move(10, 7);
    await expect.poll(() => bench.page.getByRole("tooltip").allInnerTexts()).toEqual(["4 V"]);
    await bench.move(10, 3);
    await expect.poll(() => bench.page.getByRole("tooltip").allInnerTexts()).toEqual(["↓ 2 mA"]);
    await bench.move(30, 7);
    await expect.poll(() => bench.page.getByRole("tooltip").count()).toBe(0);
  });

  it("says that sources are taken at t = 0, and why a circuit is at rest", async () => {
    const divider = Sheets.divider("0");
    const sine = { model: "sine", params: { vo: "0", va: "5", freq: "1k" } };
    await Sheets.made("resting", {
      ...divider,
      components: new Json(divider).field("components").list((each) => {
        const part = each.object();
        return part["name"] === "V1" ? { ...part, part: "voltage-sine", waveform: sine } : part;
      }),
    });
    await bench.run("Operating point");
    const said = bench.page.locator(".op-view .sources-line");
    await expect.poll(() => said.innerText()).toContain("Sources are taken at t = 0: V1 0 V");
    expect(await said.innerText()).toContain("the whole circuit is at rest; give V1 an offset");
    await said.getByRole("button", { name: "V1" }).click();
    await expect.poll(() => bench.field("Name").inputValue()).toBe("V1");
    // Once the source is changed, nothing is said from the run of the drawing as it was, in the dialog either.
    await bench.enter(bench.field("Offset (V)"), "5");
    await expect.poll(() => said.count()).toBe(0);
    await bench.page.keyboard.press("F5");
    const dialog = bench.page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Run", exact: true }).waitFor();
    expect(await dialog.locator(".sources-line").count()).toBe(0);
    await bench.page.keyboard.press("Escape");
    // Undone back to the drawing that ran, it speaks again.
    // By the button: in a field, Ctrl+Z takes back the typing.
    await bench.page.getByRole("button", { name: "Undo (Ctrl+Z)" }).click();
    await expect.poll(() => said.innerText()).toContain("the whole circuit is at rest");
  });

  it("never mixes the values of two open projects", async () => {
    await Sheets.made("ten", Sheets.divider("10"));
    await Sheets.show("V");
    await Sheets.solved();
    await Sheets.made("twenty", Sheets.divider("20"));
    await expect.poll(() => Sheets.written()).toEqual([]);
    await Sheets.solved();
    await expect.poll(() => Sheets.written()).toEqual(["20 V", "8 V"]);
    await bench.page.getByRole("tab", { name: "ten" }).click();
    await expect.poll(() => Sheets.written()).toEqual(["10 V", "4 V"]);
  });

  it("lists every value a transistor reports, with a search", async () => {
    await Sheets.made("device", Sheets.transistor());
    await Sheets.solved();
    await bench.click(10, 7);
    const panel = bench.page.locator(".device");
    await expect.poll(() => panel.innerText()).toMatch(/IC\s+[\d.]+ [µm]A/);
    expect(await panel.innerText()).toMatch(/VCE\s+[\d.]+ [m]?V/);
    await expect.poll(() => panel.innerText(), MODEL_VALUES).toMatch(/Region\s+(saturation|active)/);
    await panel.getByRole("button", { name: /All values \(\d+\)/ }).click();
    await panel.getByLabel("Search values").fill("polarity_sign");
    await expect.poll(() => panel.locator(".more dd").allInnerTexts()).toEqual(["1"]);
  });

  it("drags two hundred parts with the values on as without", async () => {
    await Sheets.made("many", Sheets.ladder(100));
    expect(await bench.run("Operating point")).toContain("Done");
    await bench.page.keyboard.press("Shift+F4");
    // Zoomed in: two hundred parts fitted are too small for any value to be written.
    await bench.move(6, 0);
    // Two notches: an event zooms one at most.
    await bench.page.mouse.wheel(0, -600);
    await bench.page.mouse.wheel(0, -600);
    const without = await Sheets.drag(6, 0);
    await Sheets.show("V I");
    await expect.poll(async () => (await Sheets.written()).length).toBeGreaterThan(150);
    const withValues = await Sheets.drag(6, 0);
    console.log(`a step of a drag: ${without.toFixed(1)} ms without values, ${withValues.toFixed(1)} ms with`);
    expect(withValues).toBeLessThan(Math.max(50, 2 * without));
  });
});
