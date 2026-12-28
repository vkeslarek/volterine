import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { Bench } from "./Bench";

const bench = new Bench();

describe("the application in a browser", () => {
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

  it("the palette finds a part by letter and by name", async () => {
    const search = bench.page.getByPlaceholder("Search parts");
    for (const wanted of ["R", "resistor"]) {
      await search.fill(wanted);
      expect(await bench.part("Resistor").isVisible()).toBe(true);
      expect(await bench.part("Capacitor").count()).toBe(0);
    }
  });

  it("a part is placed by click and by drag", async () => {
    await bench.newProject("place");
    await bench.part("Resistor").click();
    await bench.click(0, 0);
    await bench.click(10, 0);
    await bench.page.keyboard.press("Escape");
    await bench.click(20, 0);
    expect((await bench.saved("place")).components.map((each) => each.name)).toEqual(["R1", "R2"]);
    await bench.part("Capacitor").hover();
    await bench.page.mouse.down();
    await bench.move(5, 8);
    await bench.page.mouse.up();
    await bench.part("Capacitor").hover();
    await bench.page.mouse.down();
    await bench.page.mouse.move(700, 10);
    await bench.page.mouse.up();
    await bench.page.keyboard.press("Escape");
    const design = await bench.saved("place");
    // The file holds the components sorted by name.
    expect(design.components.map((each) => [each.name, ...each.at])).toEqual([
      ["C1", 5, 8],
      ["R1", 0, 0],
      ["R2", 10, 0],
    ]);
  });

  it("a drag on empty sheet selects", async () => {
    await bench.newProject("select");
    await bench.place("Resistor", 5, 0);
    await bench.place("Capacitor", 5, 8);
    await bench.drag([0, -3], [10, 3]);
    expect(await bench.field("Name").inputValue()).toBe("R1");
    await bench.page.keyboard.down("Shift");
    await bench.drag([0, 5], [10, 11]);
    await bench.page.keyboard.up("Shift");
    expect(await bench.page.locator(".properties .kind").innerText()).toBe("2 elements");
    await bench.drag([5, 0], [5, 3]);
    const design = await bench.saved("select");
    expect(design.components.map((each) => each.at)).toEqual([
      [5, 11],
      [5, 3],
    ]);
  });

  it("copy and paste between two tabs", async () => {
    await bench.newProject("source");
    await bench.place("Resistor", 5, 0);
    await bench.click(5, 0);
    await bench.page.keyboard.press("Control+c");
    await bench.newProject("target");
    for (const x of [5, 15]) {
      await bench.page.keyboard.press("Control+v");
      await bench.click(x, 4);
    }
    expect((await bench.saved("target")).components.map((each) => each.name)).toEqual(["R1", "R2"]);
    await bench.page.getByRole("tab", { name: "source" }).click();
    await bench.page.keyboard.press("Control+v");
    await bench.click(5, 10);
    expect((await bench.saved("source")).components.map((each) => each.name)).toEqual(["R1", "R2"]);
  });

  it("a terminal shows a crosshair", async () => {
    await bench.newProject("cross");
    await bench.place("Resistor", 8, 0);
    const canvas = bench.page.locator("svg.canvas");
    await bench.move(11, 0);
    expect(await canvas.evaluate((element) => getComputedStyle(element).cursor)).toBe("crosshair");
    await bench.move(12, 0);
    expect(await canvas.evaluate((element) => getComputedStyle(element).cursor)).not.toBe("crosshair");
    await bench.click(11, 0);
    await bench.click(15, 4);
    await bench.page.mouse.dblclick(...(await bench.at(18, 8)));
    const design = await bench.saved("cross");
    expect(design.wires.length).toBeGreaterThanOrEqual(2);
    expect(design.wires.flatMap((wire) => [wire[0], wire[1], wire[2], wire[3]]).every(Number.isInteger)).toBe(true);
  });

  it("properties show common params and find the others", async () => {
    await bench.newProject("params");
    await bench.unfold();
    await bench.place("NMOS", 8, 4);
    await bench.click(8, 4);
    await bench.page.locator(".properties").getByLabel("Model").selectOption("Bsim4");
    expect(await bench.field("Channel length (m)").isVisible()).toBe(true);
    expect(await bench.field("Channel width (m)").isVisible()).toBe(true);
    expect(await bench.field("Threshold voltage at zero bias (V)").count()).toBe(0);
    const started = Date.now();
    await bench.page.getByRole("button", { name: /All parameters/ }).click();
    await bench.page.getByLabel("Search parameters").fill("vth0");
    await bench.enter(bench.field("Threshold voltage at zero bias (V)"), "0.5");
    expect(Date.now() - started).toBeLessThan(5000);
    expect((await bench.saved("params")).components[0]?.params["vth0"]).toBe("0.5");
  });

  it("a source takes a waveform and a transistor another model", async () => {
    await bench.newProject("models");
    await bench.unfold();
    await bench.place("DC voltage", 0, 6);
    await bench.click(0, 6);
    await bench.page.locator(".properties").getByLabel("Shape").selectOption("pulse");
    expect(await bench.page.locator(".properties section", { hasText: "Waveform" }).locator(".field").count()).toBe(9);
    await bench.place("NMOS", 12, 4);
    await bench.click(12, 4);
    await bench.enter(bench.field("Channel length (m)"), "2u");
    await bench.enter(bench.field("Channel width (m)"), "20u");
    await bench.page.locator(".properties").getByLabel("Model").selectOption("Bsim4");
    const transistor = (await bench.saved("models")).components.find((each) => each.name === "M1");
    expect(transistor?.model).toBe("Bsim4");
    expect(transistor?.params).toMatchObject({ l: "2u", w: "20u" });
  });

  it("a probe is placed and named", async () => {
    await bench.newProject("probe");
    await bench.lowPass();
    await bench.page.keyboard.press("p");
    await bench.click(13, 0);
    await bench.enter(bench.field("Name"), "vout");
    await bench.page.keyboard.press("p");
    await bench.click(11, 0);
    await bench.enter(bench.field("Name"), "charge");
    const design = await bench.saved("probe");
    expect(design.probes).toMatchObject([
      { name: "charge", measures: "current", terminal: "R1.n" },
      { name: "vout", measures: "voltage", at: [13, 0] },
    ]);
  });

  it("each analysis shows its result", async () => {
    await bench.newProject("low_pass");
    await bench.lowPass();
    await bench.click(0, 6);
    await bench.enter(bench.field("AC magnitude (V)"), "1");
    await bench.page.keyboard.press("p");
    await bench.click(13, 0);
    expect(await bench.run("Operating point")).toContain("Done");
    await expect.poll(() => bench.results.locator(".readings tbody").innerText()).toContain("5 V");
    for (const [analysis, plots] of [
      ["DC sweep", 1],
      ["AC", 2],
      ["Transient", 1],
    ] as const) {
      expect(await bench.run(analysis)).toContain("Done");
      // A Bode plot has two panes: the drawing says how many axes it has by their names.
      await bench.results.locator(".legend li").first().waitFor();
      expect(await bench.results.getByRole("application", { name: "Plot" }).count()).toBe(1);
      expect(await bench.results.getByRole("checkbox", { name: "wrap phase" }).count()).toBe(plots - 1);
    }
  });

  it("the run settings are kept", async () => {
    await bench.newProject("settings");
    await bench.lowPass();
    await bench.page.keyboard.press("F5");
    await bench.page.getByRole("radio", { name: "Transient" }).click();
    await bench.enter(bench.page.getByRole("dialog").getByLabel("stop time (s)"), "2m");
    await bench.enter(bench.page.getByRole("dialog").getByLabel("temperature (°C)"), "50");
    expect(await bench.run("Transient")).toContain("Done");
    const design = await bench.saved("settings");
    expect([design.run.analysis, design.run.transient.stop, design.run.temperature]).toEqual(["transient", "2m", "50"]);
  });

  it("a project is turned, undone, saved, closed and reopened, and a failure is shown", async () => {
    await bench.newProject("again");
    await bench.place("Resistor", 5, 0);
    await bench.click(5, 0);
    await bench.page.keyboard.press("r");
    expect((await bench.saved("again")).components[0]?.turn).toBe(1);
    await bench.page.keyboard.press("Control+z");
    expect((await bench.saved("again")).components[0]?.turn).toBe(0);
    await bench.enter(bench.field("Resistance (Ω)"), "4.7k");
    await bench.page.getByRole("button", { name: "Close again" }).click();
    await bench.page.getByRole("dialog").getByRole("button", { name: "Save and close" }).click();
    await bench.page.getByRole("button", { name: "Open", exact: true }).click();
    await bench.page.getByRole("textbox", { name: "Folder" }).fill(`${bench.folder}/again`);
    await bench.page.getByRole("dialog").getByRole("button", { name: "Open", exact: true }).click();
    await bench.page.getByRole("tab", { name: "again" }).waitFor();
    expect((await bench.saved("again")).components[0]?.params["r"]).toBe("4.7k");
    await bench.page.keyboard.press("F5");
    expect(await bench.run("Operating point")).toContain("Failed");
    await bench.results
      .getByRole("button", { name: /not connected/ })
      .first()
      .click();
    expect(await bench.field("Name").inputValue()).toBe("R1");
  });

  it("the theme follows the system and the button", async () => {
    const background = () => bench.page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    const button = () => bench.page.getByRole("button", { name: /Colours/ });
    expect(await background()).toBe("rgb(243, 243, 235)");
    await bench.open("dark");
    expect(await background()).toBe("rgb(34, 33, 30)");
    await button().click();
    expect(await background()).toBe("rgb(243, 243, 235)");
    await button().click();
    expect(await background()).toBe("rgb(34, 33, 30)");
  });

  it("a part turns in hand by the bar and after by the menu, and a source stands upright", async () => {
    await bench.newProject("turning");
    await bench.place("DC voltage", 0, 6);
    await bench.part("Resistor").click();
    await bench.move(10, 4);
    await bench.page.getByRole("button", { name: "Turn right" }).click();
    expect(await bench.page.locator(".hint-line").innerText()).toContain("R turn");
    await bench.click(10, 4);
    await bench.page.keyboard.press("Escape");
    await bench.page.mouse.click(...(await bench.at(10, 4)), { button: "right" });
    await bench.page.getByRole("menuitem", { name: /Flip top to bottom/ }).click();
    const design = await bench.saved("turning");
    expect(design.components.map((each) => [each.name, each.turn, each.mirror])).toEqual([
      ["R1", 1, true],
      ["V1", 1, false],
    ]);
  });

  it("wires follow a part, a drag tidies them and only deleting disconnects", async () => {
    await bench.newProject("follow");
    await bench.place("Resistor", 5, 0);
    await bench.place("Resistor", 20, 0);
    await bench.click(8, 0);
    await bench.click(17, 0);
    await bench.page.keyboard.press("Escape");
    const joined = async () => (await bench.page.locator("svg.canvas .wire").count()) > 0;
    await bench.drag([20, 0], [20, 8]);
    expect(await joined()).toBe(true);
    const moved = await bench.saved("follow");
    const ends = moved.wires.flatMap(([x1, y1, x2, y2]) => [
      `${String(x1)},${String(y1)}`,
      `${String(x2)},${String(y2)}`,
    ]);
    expect(ends).toContain("8,0");
    expect(ends).toContain("17,8");
    // The level piece slid down with its terminal, and a new one joins it to R1.
    await bench.click(12, 8);
    expect(await bench.field("Net name").isVisible()).toBe(true);
    await bench.page.keyboard.press("Delete");
    expect((await bench.saved("follow")).wires.length).toBeLessThan(moved.wires.length);
  });

  it("a param is found by its title and a battery offers no waveform", async () => {
    await bench.newProject("titles");
    await bench.place("Battery", 4, 6);
    await bench.click(4, 6);
    expect(await bench.field("DC voltage (V)").inputValue()).toBe("9");
    expect(await bench.page.locator(".properties").getByLabel("Shape").count()).toBe(0);
    await bench.page.getByRole("button", { name: /All parameters/ }).click();
    await bench.page.getByLabel("Search parameters").fill("magnitude");
    expect(await bench.field("AC magnitude (V)").isVisible()).toBe(true);
    // Enter leaves the field: the next shortcut reaches the sheet and not the value.
    await bench.enter(bench.field("DC voltage (V)"), "12");
    await bench.page.keyboard.press("r");
    const [battery] = (await bench.saved("titles")).components;
    expect([battery?.params["dc"], battery?.turn]).toEqual(["12", 2]);
  });

  it("a constant curve is scaled around its value and the pointer reads it", async () => {
    await bench.newProject("flat");
    await bench.lowPass();
    await bench.page.keyboard.press("p");
    await bench.click(13, 0);
    await bench.page.keyboard.press("F5");
    expect(await bench.run("Transient")).toContain("Done");
    await bench.results.locator(".legend li").first().waitFor();
    const box = await bench.results.getByRole("application", { name: "Plot" }).boundingBox();
    await bench.page.mouse.move((box?.x ?? 0) + (box?.width ?? 0) / 2, (box?.y ?? 0) + (box?.height ?? 0) / 2);
    await expect.poll(() => bench.page.locator(".plot-tip").innerText()).toContain("5 V");
    await bench.page.screenshot({ path: join(tmpdir(), "volterine-flat.png") });
  });

  it("a label laid takes its name from the keys at once", async () => {
    await bench.newProject("label");
    await bench.place("Resistor", 5, 0);
    await bench.page.keyboard.press("l");
    await bench.click(8, 0);
    await bench.page.keyboard.type("stage_one");
    await bench.page.keyboard.press("Enter");
    await bench.page.keyboard.press("Escape");
    expect((await bench.saved("label")).labels.map((each) => each.name)).toEqual(["stage_one"]);
  });

  it("five hundred parts pan and zoom fluently", async () => {
    await bench.newProject("many");
    const design = await bench.saved("many");
    const components = Array.from({ length: 500 }, (_, place) => ({
      id: `R${String(place + 1)}`,
      name: `R${String(place + 1)}`,
      part: "resistor",
      model: "Resistor",
      at: [(place % 25) * 8, Math.floor(place / 25) * 4] as const,
      turn: 0,
      mirror: false,
      params: { r: "1k" },
    }));
    bench.write("many", { ...design, components });
    await bench.open();
    await bench.page.getByRole("button", { name: "Open", exact: true }).click();
    await bench.page.getByRole("textbox", { name: "Folder" }).fill(`${bench.folder}/many`);
    await bench.page.getByRole("dialog").getByRole("button", { name: "Open", exact: true }).click();
    await bench.page.locator(".symbol.placed").nth(499).waitFor({ state: "attached" });
    await bench.page.evaluate(() => {
      const frames: number[] = [];
      const count = (time: number) => {
        frames.push(time);
        requestAnimationFrame(count);
      };
      requestAnimationFrame(count);
      Reflect.set(window, "frames", frames);
    });
    const started = await bench.page.evaluate(() => performance.now());
    await bench.move(20, 10);
    await bench.page.mouse.down({ button: "middle" });
    for (let step = 0; step < 40; step += 1) {
      await bench.move(20 + (step % 20), 10 + (step % 7));
    }
    await bench.page.mouse.up({ button: "middle" });
    for (let step = 0; step < 40; step += 1) {
      await bench.page.mouse.wheel(0, step < 20 ? 100 : -100);
    }
    const [ended, frames] = await bench.page.evaluate(() => [performance.now(), Reflect.get(window, "frames")]);
    const count = Array.isArray(frames) ? frames.length : 0;
    expect((count * 1000) / (ended - started)).toBeGreaterThanOrEqual(30);
  });
});
