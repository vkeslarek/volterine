//! The analyses of the catalog with a real pointer: the ticks and the forms of the run dialog, the tables, the map of
//! poles and zeros, the Smith chart, and what is said before a run that cannot be done.

import { join } from "node:path";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { DesignReader, type Component, type Design } from "../../src/model/Design";
import { Bench } from "./Bench";

const bench = new Bench();

/** A run of several analyses compiles each: what it gives is waited for this long. */
const LONG = { timeout: 200_000 };

/** What these tests draw and read. */
class Analyses {
  /** A part with no turn. */
  public static part(name: string, part: string, model: string, x: number, params: Record<string, string>): Component {
    return { id: "", name, part, model, at: [x, 0], turn: 0, mirror: false, params };
  }

  /** Writes a drawing over a new project and opens it again. */
  public static async drawn(name: string, changes: Partial<Design>): Promise<void> {
    await bench.newProject(name);
    bench.write(name, { ...DesignReader.empty(), ...changes });
    await bench.open();
    await bench.page.getByRole("button", { name: "Open", exact: true }).click();
    await bench.page.getByRole("dialog").getByRole("textbox").first().fill(join(bench.folder, name));
    await bench.page.getByRole("dialog").getByRole("button", { name: "Open", exact: true }).click();
    await bench.page.getByRole("tab", { name }).waitFor();
  }

  /** Two ports, and a line of 75 ohms between them. */
  public static async line(name: string): Promise<void> {
    await Analyses.drawn(name, {
      components: [
        Analyses.part("P1", "port", "Port", 3, { number: "1", impedance: "50" }),
        Analyses.part("T1", "line-lossless", "LosslessTransmissionLine", 12, { z0: "75", td: "1n" }),
        Analyses.part("P2", "port", "Port", 27, { number: "2", impedance: "50" }),
      ],
      labels: [
        { name: "a", at: [0, 0] },
        { name: "a", at: [8, -1] },
        { name: "b", at: [16, -1] },
        { name: "b", at: [24, 0] },
      ],
      grounds: [
        [8, 1],
        [16, 1],
      ],
    });
  }

  public static async choose(analysis: string): Promise<void> {
    if ((await bench.page.getByRole("dialog").count()) === 0) {
      await bench.page.keyboard.press("F5");
    }
    await bench.page.getByRole("radio", { name: analysis, exact: true }).click();
  }

  public static run(): Promise<void> {
    return bench.page.getByRole("dialog").getByRole("button", { name: "Run", exact: true }).click();
  }
}

describe("the analyses of the catalog", () => {
  beforeAll(async () => {
    await bench.start();
  });
  afterAll(async () => {
    await bench.stop();
  });
  beforeEach(async () => {
    await bench.open();
  });

  it("run the ticked ones in order, and the fault of one stops none of the others", async () => {
    await bench.newProject("ticked");
    await bench.lowPass("AC small signal");
    await bench.page.keyboard.press("p");
    await bench.click(13, 0);
    await bench.page.keyboard.press("Escape");
    await Analyses.choose("Noise");
    const dialog = bench.page.getByRole("dialog");
    expect(await dialog.getByLabel("Output", { exact: true }).locator("option:checked").innerText()).toContain(
      "probe1",
    );
    expect(await dialog.getByLabel("Input source").locator("option:checked").innerText()).toBe("V1");
    expect(await dialog.getByLabel("From (Hz)").inputValue()).toBe("10");
    expect(await dialog.getByLabel("Points per decade").isVisible()).toBe(false);
    await dialog.getByText("More", { exact: true }).click();
    expect(await dialog.getByLabel("Points per decade").inputValue()).toBe("10");
    await bench.page.getByRole("checkbox", { name: "Run AC" }).check();
    await bench.page.getByRole("checkbox", { name: "Run Sensitivity" }).check();
    await bench.page.getByRole("checkbox", { name: "Run Periodic steady state" }).check();
    await Analyses.run();
    // The periodic one has no source that repeats: it fails by itself.
    await expect.poll(() => bench.results.getByRole("tab").count(), LONG).toBe(3);
    await expect.poll(() => bench.results.locator(".run-state.failed").count(), LONG).toBe(1);
    await expect
      .poll(() => bench.results.getByRole("tab").allTextContents())
      .toEqual(["AC 1", "Noise 1", "Sensitivity 1"]);
    expect(await bench.results.innerText()).toContain("No source of the drawing repeats");
    await bench.results.getByRole("tab", { name: "Noise" }).click();
    await expect.poll(() => bench.results.locator(".readings").innerText()).toContain("Total at the output");
    const legend = await bench.results.locator(".legend li span:not(.swatch)").allInnerTexts();
    expect(legend).toContain("Output noise");
    // What is nothing of the drawing is never marked as gone from it, and its curve is drawn.
    expect(await bench.results.locator(".legend").innerText()).not.toContain("removed");
    await bench.results.getByRole("tab", { name: "Sensitivity" }).click();
    await expect.poll(() => bench.results.locator(".readings").innerText()).toContain("R1 r");
  });

  it("keep More open over a fault on one of its fields", async () => {
    await bench.newProject("hidden");
    await bench.lowPass("AC small signal");
    await Analyses.choose("Noise");
    const dialog = bench.page.getByRole("dialog");
    const more = dialog.getByText("More", { exact: true });
    const points = dialog.getByLabel("Points per decade");
    await more.click();
    await points.fill("1x");
    await points.press("Tab");
    await expect.poll(() => dialog.innerText()).toContain("is not a number");
    await more.click();
    expect(await points.isVisible()).toBe(true);
    await points.fill("10");
    await points.press("Tab");
    await expect.poll(() => dialog.innerText()).not.toContain("is not a number");
    await more.click();
    expect(await points.isVisible()).toBe(false);
  });

  it("draw S parameters on a Smith chart beside the transmissions, read at the pointer", async () => {
    await Analyses.line("line");
    await Analyses.choose("S parameters");
    expect(await bench.page.getByRole("dialog").innerText()).toContain("1: P1, 50 Ω · 2: P2, 50 Ω");
    await Analyses.run();
    expect(await bench.ended()).toContain("Done");
    const chart = bench.results.getByRole("img", { name: "Smith chart" });
    await expect.poll(() => chart.locator("polyline").count()).toBe(2);
    const legend = await bench.results.locator(".legend li span:not(.swatch)").allInnerTexts();
    expect(legend).toEqual(["S12", "S21"]);
    const dot = await chart.locator("circle.dot").first().boundingBox();
    await bench.page.mouse.move((dot?.x ?? 0) + (dot?.width ?? 0) / 2, (dot?.y ?? 0) + (dot?.height ?? 0) / 2);
    const reading = bench.results.locator(".reflection-chart figcaption");
    await expect.poll(() => reading.innerText()).toContain("S11 at 1 MHz");
    expect(await reading.innerText()).toContain("reference 50 Ω");
    // A reflection is added to the curves in dB from the list.
    await bench.results.locator(".signals").getByRole("button", { name: "S11" }).click();
    await expect.poll(() => bench.results.locator(".legend li span:not(.swatch)").allInnerTexts()).toContain("S11");
    await bench.results.getByRole("radio", { name: "Polar" }).click();
    await expect.poll(() => bench.results.getByRole("img", { name: "Polar plot" }).count()).toBe(1);
  });

  it("map poles and zeros, and give the transfer function", async () => {
    await Analyses.drawn("ringing", {
      components: [
        Analyses.part("V1", "voltage-ac", "VoltageSource", 3, { dc: "0", acmag: "1" }),
        Analyses.part("R1", "resistor", "Resistor", 13, { r: "100" }),
        Analyses.part("L1", "inductor", "Inductor", 23, { l: "1m" }),
        Analyses.part("C1", "capacitor", "Capacitor", 33, { c: "1n" }),
      ],
      labels: [
        { name: "a", at: [0, 0] },
        { name: "a", at: [10, 0] },
        { name: "b", at: [16, 0] },
        { name: "b", at: [20, 0] },
        { name: "vo", at: [26, 0] },
        { name: "vo", at: [30, 0] },
      ],
      grounds: [
        [6, 0],
        [36, 0],
      ],
      probes: [{ id: "", name: "vout", measures: "voltage", at: [30, 0] }],
    });
    await Analyses.choose("Poles and zeros");
    await bench.page.getByRole("checkbox", { name: "Run Transfer function" }).check();
    await Analyses.run();
    await expect.poll(() => bench.results.getByRole("tab").count(), LONG).toBe(2);
    expect(await bench.ended()).toContain("Done");
    await bench.results.getByRole("tab", { name: "Poles and zeros" }).click();
    const map = bench.results.getByRole("img", { name: "Poles and zeros" });
    await expect.poll(() => map.locator("g.root").count()).toBe(2);
    await map.locator("g.root").first().hover();
    await expect.poll(() => bench.results.locator(".root-map figcaption").innerText()).toContain("pole at -50 k");
    await bench.results.getByRole("tab", { name: "Transfer function" }).click();
    await expect.poll(() => bench.results.locator(".readings").innerText()).toContain("Output resistance");
    expect(await bench.results.innerText()).toContain("Gain");
  });

  it("show one period of a rectifier, and say in words when none is found", async () => {
    await Analyses.drawn("periodic", {
      components: [
        {
          ...Analyses.part("V1", "voltage-sine", "VoltageSource", 3, {}),
          waveform: { model: "sine", params: { vo: "0", va: "5", freq: "1k" } },
        },
        Analyses.part("D1", "diode", "Diode", 13, {}),
        Analyses.part("R1", "resistor", "Resistor", 23, { r: "1k" }),
        Analyses.part("C1", "capacitor", "Capacitor", 33, { c: "10u" }),
      ],
      labels: [
        { name: "a", at: [0, 0] },
        { name: "a", at: [10, 0] },
        { name: "vo", at: [16, 0] },
        { name: "vo", at: [20, 0] },
        { name: "vo", at: [30, 0] },
      ],
      grounds: [
        [6, 0],
        [26, 0],
        [36, 0],
      ],
      probes: [{ id: "", name: "vout", measures: "voltage", at: [20, 0] }],
    });
    await Analyses.choose("Periodic steady state");
    await Analyses.run();
    expect(await bench.ended()).toContain("Done");
    await expect.poll(() => bench.results.locator(".legend li span:not(.swatch)").allInnerTexts()).toContain("vout");
    // A period that is not one of the source's finds no periodic state.
    await Analyses.choose("Periodic steady state");
    await bench.enter(bench.page.getByRole("dialog").getByLabel("Period (s)"), "0.7m");
    await Analyses.run();
    await expect.poll(() => bench.results.locator(".run-state.failed").count(), LONG).toBe(1);
    expect(await bench.results.innerText()).toContain("did not settle into a periodic state");
  });

  it("say before the run what stops it, and offer to place a port", async () => {
    await bench.newProject("refused");
    await bench.lowPass("AC small signal");
    await Analyses.choose("S parameters");
    const dialog = bench.page.getByRole("dialog");
    expect(await dialog.innerText()).toContain("place at least one Port");
    await dialog.getByRole("button", { name: "Place a port" }).click();
    await expect.poll(() => bench.page.getByRole("dialog").count()).toBe(0);
    await bench.click(22, 0);
    await bench.page.keyboard.press("Escape");
    expect((await bench.saved("refused")).components.map((each) => each.name)).toContain("P1");
  });
});
