/** What a hand meets: drags of marks and parts, the probe tool, keys and focus, reach far out and close in. */

import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { Component, Design } from "../../src/model/Design";
import { Bench } from "./Bench";

const bench = new Bench();

/** What the suite does with the hand, over the sheet as it is drawn now. */
class Hand {
  /** A new project holding `drawing`, opened again from the disk. */
  public static async load(name: string, drawing: Partial<Design>): Promise<void> {
    await bench.newProject(name);
    bench.write(name, { ...(await bench.saved(name)), ...drawing });
    await bench.page.getByRole("button", { name: `Close ${name}` }).click();
    await bench.page.getByRole("button", { name: "Open", exact: true }).click();
    await bench.page.getByRole("textbox", { name: "Folder" }).fill(`${bench.folder}/${name}`);
    await bench.page.getByRole("dialog").getByRole("button", { name: "Open", exact: true }).click();
    await bench.page.locator(".symbol.placed").nth(1).waitFor();
  }

  /** A source standing upright with its middle at (`x`, 6). */
  public static source(name: string, x: number): Component {
    return {
      id: name,
      name,
      part: "voltage-dc",
      model: "VoltageSource",
      at: [x, 6],
      turn: 1,
      mirror: false,
      params: { dc: "5" },
    };
  }

  /** The loop of the user's picture: a sine source at the left, a resistor on top, a ground at the lower right. */
  public static async loop(name: string): Promise<void> {
    await Hand.load(name, {
      components: [
        {
          id: "R1",
          name: "R1",
          part: "resistor",
          model: "Resistor",
          at: [14, -2],
          turn: 0,
          mirror: false,
          params: { r: "1k" },
        },
        {
          id: "V1",
          name: "V1",
          part: "voltage-sine",
          model: "VoltageSource",
          at: [0, 6],
          turn: 1,
          mirror: false,
          params: {},
          waveform: { model: "sine", params: { vo: "0", va: "1", freq: "1k" } },
        },
      ],
      wires: [
        [0, -2, 0, 3],
        [0, -2, 11, -2],
        [17, -2, 26, -2],
        [26, -2, 26, 15],
        [0, 15, 26, 15],
        [0, 9, 0, 15],
      ],
      grounds: [[26, 15]],
    });
  }

  /** The page point of a grid point, whatever the zoom. */
  public static async at(x: number, y: number): Promise<[number, number]> {
    const box = await bench.page.locator("svg.canvas").boundingBox();
    const transform = await bench.page.locator("svg.canvas > g").getAttribute("transform");
    const [tx = 0, ty = 0, scale = 1] = (transform?.match(/-?[\d.]+/g) ?? []).map(Number);
    return [(box?.x ?? 0) + tx + x * scale, (box?.y ?? 0) + ty + y * scale];
  }

  public static async drag(from: [number, number], to: [number, number]): Promise<void> {
    await bench.page.mouse.move(...(await Hand.at(...from)));
    await bench.page.mouse.down();
    await bench.page.mouse.move(...(await Hand.at(...to)), { steps: 8 });
    await bench.page.mouse.up();
  }

  public static async click(x: number, y: number): Promise<void> {
    await bench.page.mouse.click(...(await Hand.at(x, y)));
  }

  public static async wires(name: string): Promise<string[]> {
    return (await bench.saved(name)).wires.map((wire) => wire.join(",")).sort();
  }

  /** Whether the web view's menu would be kept shut over what `selector` finds. */
  public static stopped(selector: string): Promise<boolean> {
    return bench.page
      .locator(selector)
      .first()
      .evaluate((element) => {
        const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
        element.dispatchEvent(event);
        return event.defaultPrevented;
      });
  }
}

describe("the hand on the sheet", () => {
  beforeAll(async () => {
    await bench.start();
  });
  afterAll(async () => {
    await bench.stop();
  });
  afterEach(async (context) => {
    if (context.task.result?.state === "fail") {
      await bench.page.screenshot({
        path: join(tmpdir(), `volterine-fail-${context.task.name.slice(0, 20).replaceAll(" ", "-")}.png`),
      });
    }
  });
  beforeEach(async () => {
    await bench.open();
  });

  it("a dragged source takes its two pieces along and the rest of the loop stays", async () => {
    await Hand.loop("square");
    await Hand.drag([0, 6], [-1, 6]);
    expect(await Hand.wires("square")).toEqual(
      ["-1,-2,-1,3", "-1,-2,11,-2", "-1,15,26,15", "-1,9,-1,15", "17,-2,26,-2", "26,-2,26,15"].sort(),
    );
    expect((await bench.saved("square")).grounds).toEqual([[26, 15]]);
    // Picture four of the user: the source down, and the loop must not collapse.
    await Hand.drag([-1, 6], [-1, 7]);
    expect(await Hand.wires("square")).toContain("17,-2,26,-2");
  });

  it("a ground and a voltage probe stretch a wire instead of coming off", async () => {
    await Hand.loop("marks");
    await Hand.drag([26, 16], [28, 19]);
    const first = await bench.saved("marks");
    expect(first.grounds).toEqual([[28, 18]]);
    expect(await bench.page.locator(".problems").innerText()).toContain("No problems");
    await bench.page.keyboard.press("p");
    await Hand.click(5, -2);
    await bench.page.keyboard.press("Enter");
    await Hand.drag([6, -3.2], [6, -6.2]);
    const moved = await bench.saved("marks");
    expect(moved.probes[0]?.at).toEqual([5, -5]);
    expect(await Hand.wires("marks")).toContain("5,-5,5,-2");
    expect(await bench.page.locator("svg.canvas .terminal").count()).toBe(0);
  });

  it("the probe tool rings the terminals, previews and takes what is eight pixels off", async () => {
    await Hand.loop("probes");
    await bench.page.keyboard.press("p");
    expect(await bench.page.locator(".probe-ring").count()).toBe(4);
    const [x, y] = await Hand.at(17, -2);
    await bench.page.mouse.move(x, y - 8);
    expect(await bench.page.locator(".aim .probe").getAttribute("class")).toContain("current");
    await bench.page.mouse.click(x, y - 8);
    await bench.page.keyboard.type("load");
    await bench.page.keyboard.press("Enter");
    expect((await bench.saved("probes")).probes).toMatchObject([
      { name: "load", measures: "current", terminal: "R1.n" },
    ]);
    // The current probe goes from terminal to terminal and grows no wire.
    const before = await Hand.wires("probes");
    await Hand.drag([18, -3.2], [12, -3.2]);
    expect((await bench.saved("probes")).probes[0]).toMatchObject({ terminal: "R1.p" });
    expect(await Hand.wires("probes")).toEqual(before);
    await Hand.drag([12, -3.2], [50, 30]);
    expect((await bench.saved("probes")).probes[0]).toMatchObject({ terminal: "R1.p" });
  });

  it("an open terminal's ring goes with the part while it is dragged", async () => {
    await bench.newProject("ring");
    await bench.place("Resistor", 8, 4);
    await bench.page.mouse.move(...(await Hand.at(8, 4)));
    await bench.page.mouse.down();
    await bench.page.mouse.move(...(await Hand.at(8, 10)), { steps: 5 });
    const rows = await bench.page
      .locator("svg.canvas .terminal")
      .evaluateAll((all) => all.map((each) => each.getAttribute("cy")));
    expect(rows).toEqual(["10", "10"]);
    await bench.page.mouse.up();
  });

  it("ground and the supplies are at hand with a search typed", async () => {
    await bench.newProject("supplies");
    await bench.page.getByPlaceholder("Search parts").fill("resistor");
    await bench.page.getByRole("group", { name: "Ground and supplies" }).getByRole("button", { name: "VCC" }).click();
    await Hand.click(5, 5);
    expect((await bench.saved("supplies")).labels.map((label) => label.name)).toEqual(["VCC"]);
  });

  it("after a choice in a list the keys are the sheet's again", async () => {
    await bench.newProject("choice");
    await bench.place("DC voltage", 4, 6);
    await Hand.click(4, 6);
    await bench.page.locator(".properties").getByLabel("Shape").selectOption("pulse");
    await bench.page.keyboard.press("r");
    const [source] = (await bench.saved("choice")).components;
    expect([source?.turn, source?.waveform?.model]).toEqual([2, "pulse"]);
  });

  it("a double click on a part takes the keys to its value", async () => {
    await bench.newProject("value");
    await bench.place("Resistor", 8, 4);
    await bench.page.mouse.dblclick(...(await Hand.at(8, 4)));
    await bench.page.keyboard.type("4.7k");
    await bench.page.keyboard.press("Enter");
    expect((await bench.saved("value")).components[0]?.params["r"]).toBe("4.7k");
  });

  it("a palette press released outside and a click, or a double click, lay one part", async () => {
    await bench.newProject("once");
    await bench.part("Resistor").hover();
    await bench.page.mouse.down();
    await bench.page.mouse.move(700, 10);
    await bench.page.mouse.up();
    await Hand.click(8, 4);
    await bench.page.mouse.dblclick(...(await Hand.at(20, 4)));
    await bench.page.keyboard.press("Escape");
    expect((await bench.saved("once")).components.map((each) => each.at)).toEqual([
      [8, 4],
      [20, 4],
    ]);
  });

  it("a taken name says so, and a dialog says why it refuses", async () => {
    await bench.newProject("names");
    await bench.place("Resistor", 8, 4);
    await bench.place("Resistor", 20, 4);
    await Hand.click(8, 4);
    await bench.enter(bench.field("Name"), "R2");
    expect(await bench.page.locator(".properties em").innerText()).toBe("R2 is taken.");
    await bench.page.getByRole("button", { name: "New", exact: true }).click();
    await bench.page.getByPlaceholder("low_pass").fill("names");
    await bench.page.getByRole("textbox", { name: "Folder" }).fill(bench.folder);
    await bench.page.getByRole("button", { name: "Create" }).click();
    await bench.page.getByRole("dialog").locator(".fault-item").waitFor();
  });

  it("Esc in a field of the run dialog gives the value back, and then closes", async () => {
    await bench.newProject("escape");
    await bench.page.keyboard.press("F5");
    const temperature = bench.page.getByRole("dialog").getByLabel("temperature (°C)");
    await temperature.fill("99");
    await temperature.press("Escape");
    expect(await temperature.inputValue()).toBe("27");
    await temperature.press("Escape");
    expect(await bench.page.getByRole("dialog").count()).toBe(0);
  });

  it("far out and close in, wires and terminals are hit", async () => {
    await Hand.loop("zoom");
    const centre = await Hand.at(13, 6);
    await bench.page.mouse.move(...centre);
    for (let turn = 0; turn < 20; turn += 1) {
      await bench.page.mouse.wheel(0, 300);
    }
    const [x, y] = await Hand.at(5, -2);
    // Four pixels off a wire at a fifth of the size.
    await bench.page.mouse.click(x, y + 4);
    expect(await bench.field("Net name").count()).toBe(1);
    await bench.page.keyboard.press("Escape");
    const [left, level] = await Hand.at(11, -2);
    await bench.page.mouse.move(left, level + 3);
    expect(await bench.page.locator("svg.canvas").getAttribute("class")).toContain("cursor-connect");
    await bench.page.screenshot({ path: join(tmpdir(), "volterine-far.png") });
    for (let turn = 0; turn < 40; turn += 1) {
      await bench.page.mouse.wheel(0, -300);
    }
    const [nearX, nearY] = await Hand.at(11, -2);
    await bench.page.mouse.move(nearX - 6, nearY + 6);
    expect(await bench.page.locator("svg.canvas").getAttribute("class")).toContain("cursor-connect");
  });

  it("in the smallest window the hint is one line", async () => {
    await bench.open("light", 960, 640);
    await bench.newProject("small");
    await bench.part("Resistor").click();
    const hint = bench.page.locator(".hint-line");
    expect((await hint.boundingBox())?.height).toBeLessThan(30);
    await bench.page.screenshot({ path: join(tmpdir(), "volterine-small.png") });
  });

  it("the web view's menu stays shut outside a field", async () => {
    expect(await Hand.stopped(".bar")).toBe(true);
    expect(await Hand.stopped(".search input")).toBe(false);
  });

  it("a failed run is said in plain words and shows the parts it names until the drawing changes", async () => {
    await Hand.load("shorted", {
      components: [Hand.source("V1", 0), Hand.source("V4", 10)],
      wires: [
        [0, 3, 10, 3],
        [0, 9, 10, 9],
      ],
      grounds: [[0, 9]],
    });
    await bench.page.keyboard.press("F5");
    await bench.run("Operating point");
    const fault = bench.results.locator(".run-fault");
    expect(await fault.locator(".fault-item").innerText()).toContain("the current of V1; the current of V4");
    expect(await fault.locator("details p").isVisible()).toBe(false);
    await fault.getByText("What the simulator said").click();
    expect(await fault.locator("details p").innerText()).toContain("E0503");
    await fault.getByRole("button", { name: "V4" }).click();
    expect(await bench.page.getByRole("dialog").count()).toBe(0);
    expect(await bench.field("Name").inputValue()).toBe("V4");
    expect(await bench.page.locator(".flagged rect").count()).toBe(2);
    await bench.page.keyboard.press("Delete");
    expect(await bench.page.locator(".flagged rect").count()).toBe(0);
  });

  it("a part of the circuit with no ground is marked with its wires, and no made-up net is named", async () => {
    const resistor = (name: string, x: number): Component => {
      return { ...Hand.source(name, x), part: "resistor", model: "Resistor", params: { r: "1k" } };
    };
    await Hand.load("floating", {
      components: [Hand.source("V1", 0), resistor("R1", 8), Hand.source("V3", 20), resistor("R5", 30)],
      wires: [
        [0, 3, 8, 3],
        [0, 9, 8, 9],
        [20, 3, 30, 3],
        [20, 9, 30, 9],
      ],
      grounds: [[0, 9]],
    });
    await bench.page.keyboard.press("F5");
    await bench.run("Operating point");
    const text = await bench.results.innerText();
    expect(text).toContain("These cannot be found");
    expect(text).not.toMatch(/\bn\d\b/);
    await bench.results.getByRole("button", { name: "V3" }).click();
    expect(await bench.page.locator(".flagged rect").count()).toBe(2);
    expect(await bench.page.locator(".flagged line").count()).toBe(2);
    await bench.page.screenshot({ path: join(tmpdir(), "volterine-flagged.png") });
  });

  it("a caption says the values with their units, the same after two edits and a reopening", async () => {
    await bench.newProject("caption");
    await bench.place("Sine voltage", 4, 6);
    await bench.place("Resistor", 14, 2);
    const caption = (name: string) => bench.page.locator(`.symbol.placed[data-name="${name}"] .value`).textContent();
    expect(await caption("V1")).toBe("1 V 1 kHz");
    await Hand.click(4, 6);
    await bench.enter(bench.field("Amplitude (V)"), "5");
    await bench.enter(bench.field("Frequency (Hz)"), "2k");
    await bench.enter(bench.field("Amplitude (V)"), "3");
    expect(await caption("V1")).toBe("3 V 2 kHz");
    expect(await caption("R1")).toBe("1 kΩ");
    const saved = await bench.saved("caption");
    expect(Object.keys(saved.components[1]?.waveform?.params ?? {})).toEqual(["vo", "va", "freq"]);
    await bench.page.getByRole("button", { name: "Close caption" }).click();
    await bench.page.getByRole("button", { name: "Open", exact: true }).click();
    await bench.page.getByRole("textbox", { name: "Folder" }).fill(`${bench.folder}/caption`);
    await bench.page.getByRole("dialog").getByRole("button", { name: "Open", exact: true }).click();
    await bench.page.locator(".symbol.placed").nth(1).waitFor();
    expect(await caption("V1")).toBe("3 V 2 kHz");
  });
});
