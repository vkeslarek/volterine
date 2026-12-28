//! The scale of a plot with a real pointer and wheel, on a circuit whose current spikes hide its square wave: zoom out
//! that stops at the data, the axes as things to grab, the bar of the whole run and the peaks.

import { join } from "node:path";
import { tmpdir } from "node:os";

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { DesignReader, type Design } from "../../src/model/Design";
import { Json } from "../../src/model/Json";
import { Bench } from "./Bench";

const bench = new Bench();

/** A clock of 10 kHz at 12 V straight on the base of a transistor that switches 220 Ω from 9 V. */
class Switch {
  private static part(name: string, part: string, model: string, at: [number, number], more: object) {
    return { id: name, name, part, model, at, turn: 1, mirror: false, params: {}, ...more };
  }

  public static design(): Design {
    const clock = { v1: "0", v2: "12", td: "0", tr: "1n", tf: "1n", pw: "50u", per: "100u" };
    return DesignReader.read(
      new Json({
        format: "volterine-design",
        version: 1,
        components: [
          Switch.part("Q1", "npn", "Bjt", [20, 0], {
            turn: 0,
            params: { polarity: "Npn", cjc: "200p", tf: "1n", rc: "4" },
          }),
          Switch.part("R1", "resistor", "Resistor", [22, -8], { params: { r: "220" } }),
          Switch.part("V1", "voltage-dc", "VoltageSource", [40, -8], { params: { dc: "9" } }),
          // What the collector carries to ground, which the transistor empties at each turn on: the peaks.
          Switch.part("C1", "capacitor", "Capacitor", [30, 0], { params: { c: "2n" } }),
          Switch.part("V2", "voltage-pulse", "VoltageSource", [10, 3], {
            waveform: { model: "pulse", params: clock },
          }),
        ],
        wires: [
          [22, -5, 22, -3],
          [22, -11, 40, -11],
          [10, 0, 18, 0],
          [22, -3, 30, -3],
        ],
        grounds: [
          [40, -5],
          [10, 6],
          [22, 3],
          [30, 3],
        ],
        labels: [],
        probes: [{ id: "probe1", name: "probe1", measures: "current", terminal: "Q1.c" }],
        run: {
          analysis: "transient",
          temperature: "27",
          transient: { stop: "1m" },
          ac: { from: "1k", to: "10M", per_decade: "10" },
          dc: { sweep: "V1.dc", from: "0", to: "9", step: "1" },
        },
      }),
    );
  }

  /** The project written, opened and run. */
  public static async ran(name: string): Promise<void> {
    await bench.newProject(name);
    bench.write(name, Switch.design());
    await bench.open(Plot.scheme);
    await bench.page.getByRole("button", { name: "Open", exact: true }).click();
    await bench.page.getByRole("textbox", { name: "Folder" }).fill(`${bench.folder}/${name}`);
    await bench.page.getByRole("dialog").getByRole("button", { name: "Open", exact: true }).click();
    await bench.page.getByRole("tab", { name }).waitFor();
    // A run of a hundred thousand points takes its time on a busy machine.
    bench.page.setDefaultTimeout(240_000);
    expect(await bench.run("Transient")).toContain("Done");
    await bench.results.locator(".legend li").first().waitFor();
    await expect.poll(() => Plot.frame()).toBeDefined();
  }
}

/** The plot as these tests see and take it. */
class Plot {
  public static scheme: "light" | "dark" = "light";

  /** The frame of the plot in the page: the room left of it and under it belongs to its axes. */
  public static async frame() {
    const box = await bench.results.getByRole("application", { name: "Plot" }).boundingBox();
    return box === null
      ? undefined
      : { left: box.x + 58, top: box.y + 18, width: box.width - 72, height: box.height - 42 };
  }

  public static async point(across: number, down: number): Promise<[number, number]> {
    const frame = await Plot.frame();
    return [(frame?.left ?? 0) + across * (frame?.width ?? 0), (frame?.top ?? 0) + down * (frame?.height ?? 0)];
  }

  public static async over(across: number, down: number): Promise<void> {
    await bench.page.mouse.move(...(await Plot.point(across, down)));
  }

  /** The range an axis shows, as its form reads it at a double click. */
  public static async range(axis: "x" | "y"): Promise<[number, number]> {
    const at = axis === "x" ? await Plot.point(0.5, 1) : await Plot.point(0, 0.5);
    await bench.page.mouse.dblclick(at[0] - (axis === "y" ? 25 : 0), at[1] + (axis === "x" ? 12 : 0));
    const form = bench.page.getByRole("form", { name: "Axis range" });
    const read = async (name: string) => Number(await form.getByLabel(name).inputValue());
    const range: [number, number] = [await read("from"), await read("to")];
    await form.getByRole("button", { name: "Cancel" }).click();
    return range;
  }

  /** Presses at one place of the page, moves to another and lets go. */
  public static async drag(from: [number, number], to: [number, number]): Promise<void> {
    await bench.page.mouse.move(...from);
    await bench.page.mouse.down();
    await bench.page.mouse.move(...to, { steps: 4 });
    await bench.page.mouse.up();
  }

  public static cursor(): Promise<string> {
    return bench.results.getByRole("application", { name: "Plot" }).evaluate((plot) => getComputedStyle(plot).cursor);
  }

  public static bar() {
    return bench.results.getByRole("group", { name: "The whole run" });
  }

  public static async picture(name: string): Promise<void> {
    await bench.page.screenshot({ path: join(tmpdir(), `volterine-scale-${name}-${Plot.scheme}.png`) });
  }
}

describe("the scale of a plot", () => {
  beforeAll(async () => {
    await bench.start();
  });
  afterAll(async () => {
    await bench.stop();
  });
  afterEach(async (context) => {
    if (context.task.result?.state === "fail") {
      await Plot.picture(`fail-${context.task.name.slice(0, 30).replaceAll(" ", "-")}`);
    }
  });
  beforeEach(async () => {
    Plot.scheme = "light";
    await bench.open();
  });

  it("stops at the data however far the wheel and a pan go", async () => {
    await Switch.ran("reach");
    await Plot.picture("first");
    await Plot.over(0.5, 0.5);
    for (let turn = 0; turn < 30; turn += 1) {
      await bench.page.mouse.wheel(0, 300);
    }
    const [from, to] = await Plot.range("x");
    expect(from).toBeCloseTo(-2e-5, 7);
    expect(to).toBeCloseTo(1.02e-3, 6);
    await Plot.picture("zoomed-out");
    await bench.page.keyboard.down("Control");
    await Plot.drag(await Plot.point(0.9, 0.5), await Plot.point(-20, 0.5));
    await bench.page.keyboard.up("Control");
    const [left, right] = await Plot.range("x");
    expect(left).toBeLessThan(1e-3);
    expect(right).toBeGreaterThan(1e-3);
  });

  it("tells of the peaks, shows the wave without them, marks them and goes back", async () => {
    await Switch.ran("peaks");
    const note = bench.results.getByRole("note");
    await expect.poll(() => note.innerText()).toMatch(/Peaks .*hide the rest\./);
    const before = await Plot.range("y");
    expect(before[1] - before[0]).toBeGreaterThan(0.1);
    await Plot.picture("peaks-hide");
    await note.getByRole("button", { name: "Show without them" }).click();
    await expect.poll(() => note.innerText()).toContain("are cut");
    const [low, high] = await Plot.range("y");
    expect(high).toBeGreaterThan(0.036);
    expect(high).toBeLessThan(0.06);
    expect(low).toBeGreaterThan(-0.02);
    const marks = bench.results.locator(".edge-mark");
    await expect.poll(() => marks.count()).toBeGreaterThan(5);
    expect(await marks.first().getAttribute("aria-label")).toMatch(/A at .*s$/);
    await Plot.picture("peaks-cut");
    await note.getByRole("button", { name: "Show them" }).click();
    await expect.poll(() => marks.count()).toBe(0);
    expect(await Plot.range("y")).toEqual(before);
  });

  it("works each axis by its buttons, the wheel and a drag, and the pointer says so", async () => {
    await Switch.ran("axes");
    const whole = await Plot.range("x");
    const tall = await Plot.range("y");
    const press = async (name: string) => {
      await Plot.over(0.5, 0.5);
      await bench.results.getByRole("button", { name, exact: true }).click();
    };
    await press("Zoom in on A");
    const nearer = await Plot.range("y");
    expect(nearer[1] - nearer[0]).toBeLessThan((tall[1] - tall[0]) / 1.5);
    await press("Fit A");
    expect(await Plot.range("y")).toEqual(tall);
    await press("Zoom in on time");
    const short = await Plot.range("x");
    expect(short[1] - short[0]).toBeCloseTo((whole[1] - whole[0]) / 1.6, 6);
    await press("Fit time");
    expect(await Plot.range("x")).toEqual(whole);
    const [left, bottom] = await Plot.point(0, 0.9);
    await bench.page.mouse.move(left - 25, bottom);
    expect(await Plot.cursor()).toBe("ns-resize");
    await bench.page.mouse.wheel(0, -200);
    const wheeled = await Plot.range("y");
    expect(wheeled[1] - wheeled[0]).toBeLessThan(tall[1] - tall[0]);
    expect(await Plot.range("x")).toEqual(whole);
    await Plot.drag([left - 25, bottom], [left - 25, bottom - 200]);
    const dragged = await Plot.range("y");
    expect(dragged[1] - dragged[0]).toBeLessThan((wheeled[1] - wheeled[0]) / 2);
    const [middle, under] = await Plot.point(0.5, 1);
    await bench.page.mouse.move(middle, under + 12);
    expect(await Plot.cursor()).toBe("ew-resize");
    await Plot.drag([middle, under + 12], [middle + 200, under + 12]);
    const stretched = await Plot.range("x");
    expect(stretched[1] - stretched[0]).toBeLessThan((whole[1] - whole[0]) / 1.2);
    await bench.results.getByRole("button", { name: "Fit height" }).click();
    expect(await Plot.range("x")).toEqual(stretched);
    await bench.results.getByRole("button", { name: "Fit", exact: true }).click();
    expect(await Plot.range("x")).toEqual(whole);
    expect(await bench.results.innerText()).not.toContain("Wheel zooms");
  });

  it("shows where one is on the bar of the whole run, which moves and stretches the view", async () => {
    await Switch.ran("bar");
    const whole = await Plot.range("x");
    const bar = await Plot.bar().boundingBox();
    const at = (share: number): [number, number] => [
      (bar?.x ?? 0) + share * (bar?.width ?? 0),
      (bar?.y ?? 0) + (bar?.height ?? 0) / 2,
    ];
    expect(await Plot.bar().locator(".run-bar-curve").count()).toBe(1);
    await Plot.drag(at(0.999), at(0.2));
    const [, to] = await Plot.range("x");
    expect(to).toBeCloseTo(2e-4, 5);
    await Plot.drag(at(0.1), at(0.6));
    const [from, until] = await Plot.range("x");
    expect(from).toBeCloseTo(5e-4, 5);
    expect(until - from).toBeCloseTo(2e-4, 5);
    await Plot.picture("bar");
    await bench.page.mouse.dblclick(...at(0.6));
    expect(await Plot.range("x")).toEqual(whole);
  });

  it("keeps a low area and the whole window clear, light and dark", async () => {
    for (const scheme of ["light", "dark"] as const) {
      Plot.scheme = scheme;
      await bench.open(scheme);
      await Switch.ran(`looks_${scheme}`);
      await bench.results.getByRole("note").getByRole("button", { name: "Show without them" }).click();
      await Plot.over(0.3, 0.5);
      await Plot.picture("under-the-sheet");
      // The area 180 pixels high, then as low as it goes.
      for (const [height, name, least] of [
        [180, "low", 40],
        [100, "least", 20],
      ] as const) {
        const area = await bench.results.boundingBox();
        const divider = await bench.page.getByRole("separator", { name: "Resize the results" }).boundingBox();
        const from = (divider?.y ?? 0) + 3;
        await Plot.drag([400, from], [400, from + (area?.height ?? 0) - height]);
        await Plot.over(0.3, 0.5);
        await Plot.picture(name);
        expect((await Plot.frame())?.height).toBeGreaterThan(least);
        expect(await Plot.bar().isVisible()).toBe(height === 180);
      }
      await bench.page.keyboard.press("F4");
      await Plot.over(0.3, 0.5);
      await Plot.picture("whole");
    }
  });
});
