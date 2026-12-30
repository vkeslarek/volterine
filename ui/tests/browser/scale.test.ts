//! The scale of a plot with a real pointer and wheel, on a circuit whose current spikes hide its square wave: zoom out
//! that stops at the data, the axes as things to grab, the bar of the whole run and the peaks.

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { DesignReader, type Design } from "../../src/model/Design";
import { Json } from "../../src/model/Json";
import { Bench } from "./Bench";

const bench = new Bench();

/** A clock of 10 kHz at 9 V into 220 Ω and, to ground beside it, a capacitor that each edge fills through 10 Ω. */
class Switch {
  public static design(): Design {
    const clock = { v1: "0", v2: "9", td: "0", tr: "1n", tf: "1n", pw: "50u", per: "100u" };
    const part = (name: string, part: string, model: string, at: [number, number], turn: number, more: object) => {
      return { id: name, name, part, model, at, turn, mirror: false, params: {}, ...more };
    };
    return DesignReader.read(
      new Json({
        format: "volterine-design",
        version: 1,
        components: [
          part("V1", "voltage-pulse", "VoltageSource", [0, 3], 1, {
            waveform: { model: "pulse", params: clock },
          }),
          part("R2", "resistor", "Resistor", [8, 0], 0, { params: { r: "10" } }),
          // What fills it at each edge is a peak many times the square wave of the other resistor.
          part("C1", "capacitor", "Capacitor", [14, 3], 1, { params: { c: "2n" } }),
          part("R1", "resistor", "Resistor", [22, 3], 1, { params: { r: "220" } }),
        ],
        wires: [
          [0, 0, 5, 0],
          [11, 0, 22, 0],
        ],
        grounds: [
          [0, 6],
          [14, 6],
          [22, 6],
        ],
        labels: [],
        probes: [{ id: "probe1", name: "probe1", measures: "current", terminal: "R2.p" }],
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
    await bench.open();
    await bench.page.getByRole("button", { name: "Open", exact: true }).click();
    await bench.page.getByRole("textbox", { name: "Folder" }).fill(`${bench.folder}/${name}`);
    await bench.page.getByRole("dialog").getByRole("button", { name: "Open", exact: true }).click();
    await bench.page.getByRole("tab", { name }).waitFor();
    bench.page.setDefaultTimeout(30_000);
    expect(await bench.run("Transient")).toContain("Done");
    await bench.results.locator(".legend li").first().waitFor();
    await expect.poll(() => Plot.frame()).toBeDefined();
  }
}

/** The plot as these tests see and take it. */
class Plot {
  /** The frame of the plot in the page: the room left of it and under it belongs to its axes. */
  public static async frame() {
    // By its attributes: asked at every move of the pointer, where a search by role costs many times as much.
    const box = await bench.page.locator('.results [role="application"][aria-label="Plot"]').boundingBox();
    return box === null
      ? undefined
      : { left: box.x + 58, top: box.y + 16, width: box.width - 72, height: box.height - 32 };
  }

  public static async point(across: number, down: number): Promise<[number, number]> {
    const frame = await Plot.frame();
    return [(frame?.left ?? 0) + across * (frame?.width ?? 0), (frame?.top ?? 0) + down * (frame?.height ?? 0)];
  }

  /** Opens the project `name` of the bench. */
  public static async opened(name: string): Promise<void> {
    await bench.page.getByRole("button", { name: "Open", exact: true }).click();
    await bench.page.getByRole("textbox", { name: "Folder" }).fill(`${bench.folder}/${name}`);
    await bench.page.getByRole("dialog").getByRole("button", { name: "Open", exact: true }).click();
    await bench.page.getByRole("tab", { name }).waitFor();
  }

  public static async over(across: number, down: number): Promise<void> {
    await bench.page.mouse.move(...(await Plot.point(across, down)));
  }

  /** The range an axis shows, as its form reads it at a double click. */
  public static async range(axis: "x" | "y"): Promise<[number, number]> {
    const at = axis === "x" ? await Plot.point(0.5, 1) : await Plot.point(0, 0.5);
    await bench.page.mouse.dblclick(at[0] - (axis === "y" ? 25 : 0), at[1] + (axis === "x" ? 12 : 0));
    const form = bench.page.getByRole("form", { name: "Axis range" });
    // Both ends in one asking, and the form left by its key: each asking costs on a loaded machine.
    const [from = "", to = ""] = await form.evaluate((asked) =>
      [...asked.querySelectorAll("input")].map((input) => input.value),
    );
    await bench.page.keyboard.press("Escape");
    const range: [number, number] = [Number(from), Number(to)];
    return range;
  }

  /** Types the range of an axis into its form. */
  public static async typed(axis: "x" | "y", from: string, to: string): Promise<void> {
    const at = axis === "x" ? await Plot.point(0.5, 1) : await Plot.point(0, 0.5);
    await bench.page.mouse.dblclick(at[0] - (axis === "y" ? 25 : 0), at[1] + (axis === "x" ? 12 : 0));
    const form = bench.page.getByRole("form", { name: "Axis range" });
    await form.getByLabel("From").fill(from);
    await form.getByLabel("To").fill(to);
    await form.getByRole("button", { name: "Set" }).click();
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
    await bench.page.screenshot({ path: join(tmpdir(), `volterine-scale-${name}.png`) });
  }
}

/** A source into 1 kΩ and 1 nF, the voltage of the source probed. */
class Pulse {
  /** The source: pulses of 200 ns every 50 µs from `low` to 5 V. */
  private static source(low: string) {
    const params = { v1: low, v2: "5", td: "1u", tr: "1n", tf: "1n", pw: "200n", per: "50u" };
    return { part: "voltage-pulse", params: {}, waveform: { model: "pulse", params } };
  }

  public static design(run: object = {}): Design {
    const part = (name: string, at: [number, number], turn: number, more: object) => {
      return { id: name, name, model: "VoltageSource", at, turn, mirror: false, ...more };
    };
    return DesignReader.read(
      new Json({
        format: "volterine-design",
        version: 1,
        components: [
          part("V1", [0, 3], 1, Pulse.source("1")),
          part("R1", [8, 0], 0, { part: "resistor", model: "Resistor", params: { r: "1k" } }),
          part("C1", [14, 3], 1, { part: "capacitor", model: "Capacitor", params: { c: "1n" } }),
        ],
        wires: [
          [0, 0, 5, 0],
          [11, 0, 14, 0],
        ],
        grounds: [
          [0, 6],
          [14, 6],
        ],
        labels: [],
        probes: [{ id: "probe1", name: "vin", measures: "voltage", at: [0, 0] }],
        run: {
          analysis: "transient",
          temperature: "27",
          transient: { stop: "1m" },
          ac: { from: "1k", to: "10M", per_decade: "10" },
          dc: { sweep: "V1.dc", from: "3", to: "3.9", step: "0.1" },
          ...run,
        },
      }),
    );
  }

  public static async ran(name: string, design: Design): Promise<void> {
    await bench.newProject(name);
    bench.write(name, design);
    await bench.open();
    await Plot.opened(name);
    bench.page.setDefaultTimeout(30_000);
    expect(await bench.run("Transient")).toContain("Done");
    await bench.results.locator(".legend li").first().waitFor();
    await expect.poll(() => Plot.frame()).toBeDefined();
  }
}

/** What has to be said of a result, as a person finds it: in words, or in a sign that tells them when pointed at. */
class Said {
  /** Whether `words` can be found in sight, inside the results. */
  private static async sighted(words: string): Promise<boolean> {
    const area = await bench.results.boundingBox();
    const found = bench.results.getByText(words).or(bench.results.getByTitle(words)).filter({ visible: true });
    for (const each of await found.all()) {
      const box = await each.boundingBox();
      if (box !== null && area !== null && box.height > 0 && box.y + box.height <= area.y + area.height) {
        return true;
      }
    }
    return false;
  }

  /** Holds each of `words` and the button to run again in sight with the results 150 pixels high. */
  public static async low(words: readonly string[]): Promise<void> {
    const area = await bench.results.boundingBox();
    const divider = await bench.page.getByRole("separator", { name: "Resize the results" }).boundingBox();
    const from = (divider?.y ?? 0) + 3;
    await Plot.drag([400, from], [400, from + (area?.height ?? 0) - 150]);
    await expect.poll(async () => (await bench.results.boundingBox())?.height).toBeCloseTo(150, -1);
    for (const each of words) {
      await expect.poll(() => Said.sighted(each), { message: each }).toBe(true);
    }
    const again = bench.results.getByRole("button", { name: "Run again" }).filter({ visible: true });
    await expect.poll(() => again.count()).toBe(1);
    expect((await Plot.frame())?.height).toBeGreaterThanOrEqual(60);
  }

  /** Marks the stored transient of the project `name` as one that failed. */
  public static failed(name: string): void {
    const root = join(bench.folder, name);
    const [file] = readdirSync(root, { recursive: true, encoding: "utf8" }).filter(
      (each) => each.endsWith("result.json") && readFileSync(join(root, each), "utf8").includes('"stopped"'),
    );
    const path = join(root, file ?? "");
    writeFileSync(path, readFileSync(path, "utf8").replace('"stopped"', '"failed"'));
  }
}

// What the pointer, the keys and the page do to a plot. The geometry itself, case by case, is held by the model tests
// `plot-view`, `plot-scale` and `charts`.
describe("the scale of a plot", () => {
  beforeAll(async () => {
    await bench.start();
    // The server reads the catalog at its first page, some seconds that are of the program's start and of no test.
    await bench.open();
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
    await bench.open();
  });

  it("is worked by the wheel, the axes, the bar and the keys, and shows the wave the peaks hide", async () => {
    await Switch.ran("journey");
    const whole = await Plot.range("x");
    const tall = await Plot.range("y");

    // The wheel and a pan stop at the data.
    await Plot.over(0.5, 0.5);
    for (let turn = 0; turn < 30; turn += 1) {
      await bench.page.mouse.wheel(0, 300);
    }
    const [from, to] = await Plot.range("x");
    expect(from).toBeCloseTo(-2e-5, 7);
    expect(to).toBeCloseTo(1.02e-3, 6);
    await bench.page.keyboard.down("Control");
    await Plot.drag(await Plot.point(0.9, 0.5), await Plot.point(-20, 0.5));
    await bench.page.keyboard.up("Control");
    const [left, right] = await Plot.range("x");
    expect(left).toBeLessThan(1e-3);
    expect(right).toBeGreaterThan(1e-3);
    await bench.results.getByRole("button", { name: "Fit", exact: true }).click();

    // The peaks are told, cut with their marks, and shown again.
    const note = bench.results.getByRole("note");
    await expect.poll(() => note.innerText()).toMatch(/Peaks .*hide the rest\./);
    await note.getByRole("button", { name: "Show without them" }).click();
    await expect.poll(() => note.innerText()).toContain("are cut");
    const [low, high] = await Plot.range("y");
    expect(high).toBeGreaterThan(0.036);
    expect(high).toBeLessThan(0.06);
    expect(low).toBeGreaterThan(-0.02);
    const marks = bench.results.locator(".edge-mark");
    await expect.poll(() => marks.count()).toBeGreaterThan(5);
    expect(await marks.first().getAttribute("aria-label")).toMatch(/A at .*s$/);
    await note.getByRole("button", { name: "Show them" }).click();
    await expect.poll(() => marks.count()).toBe(0);
    expect(await Plot.range("y")).toEqual(tall);

    // Each axis by its buttons, the wheel and a drag, and the pointer says so.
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
    const [edge, bottom] = await Plot.point(0, 0.9);
    await bench.page.mouse.move(edge - 25, bottom);
    expect(await Plot.cursor()).toBe("ns-resize");
    await bench.page.mouse.wheel(0, -200);
    const wheeled = await Plot.range("y");
    expect(wheeled[1] - wheeled[0]).toBeLessThan(tall[1] - tall[0]);
    expect(await Plot.range("x")).toEqual(whole);
    await Plot.drag([edge - 25, bottom], [edge - 25, bottom - 200]);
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

    // The bar of the whole run moves and stretches the view.
    const bar = await Plot.bar().boundingBox();
    const at = (share: number): [number, number] => [
      (bar?.x ?? 0) + share * (bar?.width ?? 0),
      (bar?.y ?? 0) + (bar?.height ?? 0) / 2,
    ];
    expect(await Plot.bar().locator(".run-bar-curve").count()).toBe(1);
    await Plot.drag(at(0.999), at(0.2));
    expect((await Plot.range("x"))[1]).toBeCloseTo(2e-4, 5);
    await Plot.drag(at(0.1), at(0.6));
    const [start, until] = await Plot.range("x");
    expect(start).toBeCloseTo(5e-4, 5);
    expect(until - start).toBeCloseTo(2e-4, 5);
    await bench.page.mouse.dblclick(...at(0.6));
    expect(await Plot.range("x")).toEqual(whole);

    // The keys, the right button that takes nothing of the bar, and the way back from an empty view.
    await Plot.typed("x", "0.2m", "0.4m");
    await Plot.over(0.5, 0.5);
    await bench.page.keyboard.press("ArrowRight");
    expect((await Plot.range("x"))[0]).toBeCloseTo(2.2e-4, 7);
    await Plot.bar().focus();
    await bench.page.keyboard.press("ArrowLeft");
    expect((await Plot.range("x"))[0]).toBeCloseTo(2e-4, 7);
    const held = await Plot.range("x");
    await bench.page.mouse.click(...at(0.8), { button: "right" });
    expect(await Plot.range("x")).toEqual(held);
    const before = await Plot.range("y");
    await bench.results.getByRole("button", { name: "Zoom in on A" }).focus();
    await bench.page.keyboard.press("ArrowUp");
    expect((await Plot.range("y"))[0]).toBeGreaterThan(before[0]);
    await Plot.typed("x", "5", "6");
    const empty = bench.results.locator(".empty-pane");
    await empty.waitFor();
    await empty.getByRole("button", { name: "Show all" }).click();
    await expect.poll(() => empty.count()).toBe(0);
    expect((await Plot.range("x"))[1]).toBeLessThan(1.05e-3);
  });

  it("keeps in sight, in a low area, what has to be said of a result", async () => {
    await Pulse.ran("said", Pulse.design());
    // A run that would take all day, ended by the person: what came is kept.
    await bench.page.keyboard.press("F5");
    await bench.enter(bench.page.getByRole("dialog").getByLabel("Stop time (s)"), "1000");
    await bench.page.getByRole("dialog").getByRole("button", { name: "Run", exact: true }).click();
    // The rows of this run, past all of the one before, which reached 1 ms, are in the area.
    await expect
      .poll(() => bench.results.locator(".results-about").innerText())
      .toMatch(/^(([2-9]|[1-9]\d+)(\.\d+)? ms|[\d.]+ s), [1-9][\d,]* points/);
    await bench.results.getByRole("button", { name: "Stop", exact: true }).click();
    await expect.poll(() => bench.results.innerText(), { timeout: 30_000 }).toContain("Stopped");
    await bench.click(0, 3);
    await bench.enter(bench.page.locator(".properties").getByLabel(/^Initial value/), "2");
    await bench.page.keyboard.press("Escape");
    await Said.low(["before the last change", "Stopped at"]);
    // The same result as one whose analysis failed, read from its folder again. The changed drawing is saved, so that
    // what was read again is still older than it.
    await Promise.all([
      bench.page.waitForResponse((response) => (response.request().postData() ?? "").includes('"save')),
      bench.page.keyboard.press("Control+s"),
    ]);
    Said.failed("said");
    await bench.open();
    await Plot.opened("said");
    await Said.low(["The analysis failed at"]);
  });
});
