//! The tracks of digital signals with a real pointer: a clock and a counter run, the count stepped edge by edge, written
//! in binary, opened into its bits, its tracks reordered, and taken out as changes and as a drawing.

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { DesignReader, type Design } from "../../src/model/Design";
import { Json } from "../../src/model/Json";
import { Bench } from "./Bench";

const bench = new Bench();

/** What these tests read of the plot. */
class Sight {
  /** Writes a picture of the window when `SHOTS` names a folder. */
  public static async picture(name: string): Promise<void> {
    const folder = process.env["SHOTS"];
    if (folder !== undefined) {
      await bench.page.screenshot({ path: join(folder, `${name}.png`) });
    }
  }

  /** A clock of 16 kHz into a counter of 4 bits that three constants let count up. */
  public static design(): Design {
    const part = (name: string, part: string, model: string, at: [number, number], params: object) => {
      return { id: name, name, part, model, at, turn: 0, mirror: false, params };
    };
    const tie = (name: string, down: number, level: string) =>
      part(name, "logic-constant", "LogicConstant", [0, down], { level });
    const clock = { frequency: "16k", duty: "50", delay: "0", starts: "Low" };
    const run = {
      analysis: "transient",
      temperature: "27",
      transient: { stop: "1m" },
      ac: { from: "1k", to: "10M", per_decade: "10" },
      dc: { sweep: "", from: "0", to: "1", step: "1" },
    };
    return DesignReader.read(
      new Json({
        format: "volterine-design",
        version: 1,
        components: [
          part("U1", "clock", "Clock", [0, 0], clock),
          part("U2", "counter", "Counter", [14, 3], { bits: "4", start: "0", delay: "1n" }),
          tie("U3", 2, "High"),
          tie("U4", 4, "High"),
          tie("U5", 6, "Low"),
        ],
        wires: [0, 2, 4, 6].map((down) => [3, down, 10, down]),
        grounds: [],
        labels: [],
        probes: [],
        run,
      }),
    );
  }

  /** Opens the project of these tests in a fresh page. */
  public static async opened(scheme: "light" | "dark"): Promise<void> {
    await bench.open(scheme);
    bench.page.setDefaultTimeout(30_000);
    await bench.page.getByRole("button", { name: "Open", exact: true }).click();
    await bench.page.getByRole("textbox", { name: "Folder" }).fill(join(bench.folder, "tracks"));
    await bench.page.getByRole("dialog").getByRole("button", { name: "Open", exact: true }).click();
    await bench.page.getByRole("tab", { name: "tracks" }).waitFor();
  }

  public static names(): Promise<string[]> {
    return bench.results.locator(".legend li > span:not(.swatch)").allInnerTexts();
  }

  /** The value at cursor A of the curve `name`. */
  public static read(name: string): Promise<string> {
    const row = bench.results
      .locator(".readout tbody tr")
      .filter({ has: bench.page.getByTitle(name, { exact: true }) });
    return row.locator("td").first().innerText();
  }

  /** The text of a file of the export menu. */
  public static async taken(button: string): Promise<string> {
    const coming = bench.page.waitForEvent("download");
    await bench.results.getByRole("button", { name: "Export" }).click();
    await bench.results.getByRole("button", { name: button }).click();
    const file = await (await coming).path();
    await bench.results.getByRole("button", { name: "Export" }).click();
    return readFileSync(file, "utf8");
  }
}

describe("logic tracks", () => {
  beforeAll(async () => {
    await bench.start();
    await bench.open();
  });

  afterAll(async () => {
    await bench.stop();
  });

  it("are stepped, written, opened, ordered and taken out", async () => {
    await bench.newProject("tracks");
    bench.write("tracks", Sight.design());
    await Sight.opened("light");
    expect(await bench.run("Transient")).toContain("Done");
    await bench.results.locator(".legend li").first().waitFor();
    await bench.page.keyboard.press("F4");
    const names = await Sight.names();
    const count = names.find((name) => name.includes("U2.q")) ?? "";
    const form = bench.results.getByRole("combobox", { name: `Form of ${count}` });
    await form.selectOption("binary");
    // Cursor A over the track of the count: with tracks alone they stand from the top, in the order of the legend.
    const plot = await bench.results.getByRole("application", { name: "Plot" }).boundingBox();
    const track = [(plot?.x ?? 0) + 100, (plot?.y ?? 0) + 18 + 28 * names.indexOf(count) + 11] as const;
    await bench.page.mouse.move(...track);
    await bench.page.keyboard.press("a");
    await expect.poll(() => Sight.read(count)).toBe("0b0001");
    // At an edge the cursor reads the value the level takes there.
    await bench.results.getByRole("button", { name: "Next edge of cursor A" }).click();
    await expect.poll(() => Sight.read(count)).toBe("0b0010");
    await bench.page.mouse.move(...track);
    await bench.page.keyboard.press("]");
    await expect.poll(() => Sight.read(count)).toBe("0b0011");
    await bench.page.keyboard.press("[");
    await expect.poll(() => Sight.read(count)).toBe("0b0010");
    await Sight.picture("tracks-light");
    // A bit is measured as any curve: the clock of 16 kHz.
    await bench.results.getByRole("button", { name: "Measure the curve U1.q" }).click();
    const picker = bench.results.getByRole("list", { name: "Curves" }).getByRole("combobox", { name: "Measure U1.q" });
    await picker.selectOption("period");
    await expect.poll(() => bench.results.locator(".readout").innerText()).toContain("62.5 µs");
    // A bus opens into its bits, which stand under it.
    await bench.results.getByRole("button", { name: `Show the bits of ${count}` }).click();
    await expect.poll(async () => (await Sight.names()).filter((name) => name.startsWith("bit(")).length).toBe(4);
    // A track dropped on another stands before it. The bits gain their tools as their answers come, and the legend is
    // laid anew: the drag is made once it rests, or it takes hold of what has moved away.
    await expect.poll(() => bench.results.locator(".legend li em").count()).toBe(0);
    const legend = bench.results.locator(".legend li");
    const before = await Sight.names();
    await legend.filter({ hasText: before.at(-1) ?? "" }).dragTo(legend.first());
    await expect.poll(async () => (await Sight.names())[0]).toBe(before.at(-1));
    // A net taken out comes back by Ctrl+click on its wire, and a track is carried to another plot.
    await bench.results.getByRole("button", { name: "Remove U1.q" }).click();
    await bench.page.keyboard.press("F4");
    await bench.page.keyboard.down("Control");
    await bench.click(6, 0);
    await bench.page.keyboard.up("Control");
    await expect.poll(() => Sight.names()).toContain("U1.q");
    await bench.page.keyboard.press("F4");
    await bench.results.getByRole("button", { name: "Add plot" }).click();
    await bench.results.getByRole("button", { name: "Curves", exact: true }).click();
    const [from, to] = [bench.results.locator(".card").first(), bench.results.locator(".card").nth(1)];
    const held = await from.locator(".legend li").count();
    await from.locator(".legend li").filter({ hasText: "U2.enable" }).dragTo(to.locator(".card-body"));
    await expect.poll(() => from.locator(".legend li").count()).toBe(held - 1);
    await to.getByRole("button", { name: "Delete the plot" }).click();
    // Levels alone are written as their changes, with every digit; the drawing has the values of the bus.
    const [head = "", ...rows] = (await Sight.taken("All numbers (CSV)")).trimEnd().split("\n");
    // The time, the five nets that stayed (one was carried away) and the four bits of the bus.
    expect(head.split(/,(?! )/)).toHaveLength(names.length + 4);
    // 32 edges of the clock and, a delay after every other one, a change of the count; 98 rows were run.
    expect(rows.length).toBeLessThan(55);
    expect(rows[1]).toMatch(/^[\d.e+-]+(,\d+)+$/);
    const drawing = await Sight.taken("Drawing (SVG)");
    expect(drawing).toContain(">0b0001</text>");
    expect(drawing).toContain(count);
    // At an operating point each digital net says its level on the sheet, and the bus its count, in their colour.
    await bench.page.keyboard.press("F4");
    expect(await bench.run("Operating point")).toContain("Done");
    await bench.page.getByRole("radio", { name: "V", exact: true }).click();
    const told = bench.page.locator("svg.canvas .sheet-value.wire-digital");
    await expect.poll(async () => (await told.allTextContents()).sort()).toEqual(["0", "0", "0", "0", "1", "1"]);
    await Sight.opened("dark");
    await bench.results.getByRole("tab", { name: "Transient" }).click();
    await bench.results.locator(".legend li").first().waitFor();
    await bench.page.keyboard.press("F4");
    await Sight.picture("tracks-dark");
  });
});
