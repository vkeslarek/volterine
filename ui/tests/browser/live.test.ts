//! The fast mode with a real pointer: a transient is run precisely, then fast; its result is marked, says what it did
//! not check, shows its first short pulse, and is run precisely once without moving the switch.

import { tmpdir } from "node:os";
import { join } from "node:path";

import type { Locator } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { Quantity } from "../../src/model/Quantity";
import { Bench } from "./Bench";

const bench = new Bench();

/** What these tests read of the scope of a live run and do on it. */
class Live {
  /** The screen. */
  public static screen(): Locator {
    return bench.results.getByRole("img", { name: "Scope screen" });
  }

  /** Where the screen starts. */
  public static async from(): Promise<number> {
    return Number(await Live.screen().getAttribute("data-from"));
  }

  /** How wide the screen is, and where across it the trigger is, read at one instant: it moves between two readings. */
  public static async shape(): Promise<[number, number]> {
    const [from = 0, to = 0, fired = 0] = await Live.screen().evaluate((each) =>
      ["from", "to", "fired"].map((name) => Number(each.getAttribute(`data-${name}`))),
    );
    return [Number((to - from).toPrecision(6)), Number(((fired - from) / (to - from)).toPrecision(6))];
  }

  /** The button `name` of the main bar. */
  public static top(name: string): Locator {
    return bench.page.getByRole("banner").getByRole("button", { name, exact: true });
  }

  /** Presses the button `name` of the scope. */
  public static press(name: string): Promise<void> {
    return bench.results.getByRole("button", { name, exact: true }).click();
  }

  /** A sine of 1 kHz run live in a new project, until auto-set chose two periods of it across the screen. */
  public static async begun(name: string): Promise<void> {
    await bench.newProject(name);
    await bench.lowPass("Sine voltage");
    await Live.top("Live").click();
    // With no probe, a click on a wire gives the channel.
    await bench.results.getByText("Click a wire of the drawing to see it here.").waitFor();
    await bench.settled();
    await bench.click(13, 0);
    await expect.poll(() => Live.shape(), { timeout: 60_000 }).toEqual([2e-3, 0.5]);
  }
}

describe("a fast run", () => {
  beforeAll(async () => {
    await bench.start();
    await bench.open();
  });

  afterAll(async () => {
    await bench.stop();
  });

  it("is chosen, marked, explained and run again precisely", async () => {
    await bench.newProject("live");
    bench.page.setDefaultTimeout(30_000);
    await bench.lowPass("Pulse voltage");
    // A narrow clock into a logic output: a pulse the circuit is given less than the detail for.
    await bench.place("Clock", 0, 20);
    await bench.place("Logic output", 8, 20);
    await bench.page.keyboard.press("w");
    await bench.click(3, 20);
    await bench.click(5, 20);
    await bench.page.keyboard.press("Escape");
    await bench.place("Resistor", 15, 23, 1);
    await bench.page.keyboard.press("g");
    await bench.click(15, 26);
    await bench.page.keyboard.press("Escape");
    await bench.page.keyboard.press("w");
    await bench.click(11, 20);
    await bench.click(15, 20);
    await bench.page.keyboard.press("Escape");
    await bench.click(0, 20);
    await bench.enter(bench.field("Frequency (Hz)"), "4k");
    await bench.enter(bench.field("Duty (%)"), "1");
    expect(await bench.run("Transient")).toContain("Done");
    const mark = bench.results.getByRole("button", { name: /^Fast ·/ });
    expect(await mark.count()).toBe(0);
    // The choice lives in the settings of the simulation alone.
    const fast = bench.page.getByRole("radio", { name: "Fast", exact: true });
    expect(await fast.count()).toBe(0);
    await bench.page.keyboard.press("F5");
    await bench.page.getByRole("radio", { name: "Transient" }).click();
    await fast.click();
    await bench.enter(bench.page.getByRole("dialog").getByLabel("Smallest detail (s)"), "5u");
    expect(await bench.run("Transient")).toContain("Done");
    await mark.filter({ hasText: "Fast · 5 µs" }).click();
    const panel = bench.page.getByRole("dialog", { name: "What this fast run did not check" });
    await expect.poll(() => panel.innerText()).toMatch(/shorter than the fast step, first at/);
    // Magnified to forty details around the pulse, the plot says that nothing shorter is drawn, and marks the instant.
    await panel.getByRole("button", { name: "Show the first short pulse" }).click();
    await bench.results.getByText("nothing shorter than 5 µs is drawn here").waitFor();
    await mark.click();
    await panel.getByRole("button", { name: "Run precisely" }).click();
    await mark.waitFor({ state: "detached" });
    expect(await bench.ended()).toContain("Done");
    await bench.page.keyboard.press("F5");
    expect(await fast.getAttribute("aria-checked")).toBe("true");
    // A long precise run, spoken to while it goes: held, let go on, held again and stopped.
    await bench.page.getByRole("radio", { name: "Precise", exact: true }).click();
    await bench.enter(bench.page.getByRole("dialog").getByLabel("Stop time (s)"), "20");
    await bench.page.getByRole("dialog").getByRole("button", { name: "Run", exact: true }).click();
    const press = (name: string) => bench.results.getByRole("button", { name, exact: true }).click();
    const state = bench.results.locator(".run-state");
    await press("Pause");
    await state.filter({ hasText: "paused at" }).waitFor();
    const held = await state.innerText();
    // Held, a measurement is over what came; going, it says so.
    const measured = bench.results.getByRole("region", { name: "Measurements" });
    await bench.results.getByRole("combobox", { name: "Add a measurement" }).selectOption({ index: 1 });
    await expect.poll(() => measured.innerText()).toMatch(/\d/);
    expect(await measured.innerText()).not.toContain("so far");
    await press("Continue");
    await expect.poll(() => measured.innerText()).toContain("so far");
    await press("Pause");
    await expect
      .poll(async () => [await state.innerText(), held])
      .toSatisfy(([now, before]: string[]) => now?.startsWith("paused at") === true && now !== before);
    await press("Stop");
    await bench.results.getByText(/Stopped at .*: what came is kept/).waitFor();
  });

  it("runs live on a scope worked while it goes", async () => {
    await Live.begun("continuous");
    // A sweep replaces the one before and the wave stands: the trigger stays in the middle of a screen that does not grow.
    expect(await Live.shape()).toEqual([2e-3, 0.5]);
    const before = await Live.from();
    await expect.poll(() => Live.from()).toBeGreaterThan(before);
    expect(await Live.shape()).toEqual([2e-3, 0.5]);
    expect(await bench.results.getByRole("tab").allInnerTexts()).toEqual(["Live"]);
    // The values of the moment stand on the sheet.
    await bench.page.getByRole("radio", { name: "V", exact: true }).click();
    await expect.poll(() => bench.page.locator(".sheet-value.voltage").count()).toBeGreaterThan(0);
    await bench.page.getByRole("radio", { name: "Off", exact: true }).click();
    const pace = bench.results.getByRole("combobox", { name: "Pace" });
    await pace.selectOption("0.001");
    await expect.poll(() => bench.results.locator(".pace").innerText()).toMatch(/[\d.]+ (ms|µs)\/s$/);
    await pace.selectOption("");
    await Live.press("Hold");
    const held = await Live.from();
    const clock = bench.results.getByLabel("Simulated time");
    const at = await clock.innerText();
    await expect.poll(() => clock.innerText()).not.toBe(at);
    expect(await Live.from()).toBe(held);
    await Live.press("Follow");
    await expect.poll(() => Live.from()).toBeGreaterThan(held);
    // A screen that takes long to fill is not waited on: it rolls.
    const per = bench.results.getByText("/div").first();
    for (let turn = 0; turn < 20 && (await per.innerText()) !== "1 s/div"; turn += 1) {
      await Live.press("more time per division");
    }
    await expect.poll(async () => (await Live.shape())[0]).toBe(10);
    const said = bench.results.locator(".scope-said");
    await expect.poll(() => said.innerText()).toMatch(/^rolling/);
    await Live.top("Stop").click();
    await Live.top("Live").waitFor();
  });

  it("rolls a slow sweep: the newest row at the right edge, which moves on as the run goes", async () => {
    await Live.begun("rolls");
    // Two milliseconds of screen at 100 µs of circuit time a second: twenty seconds to fill.
    await bench.results.getByRole("combobox", { name: "Pace", exact: true }).selectOption("0.0001");
    const said = bench.results.locator(".scope-said");
    await expect.poll(() => said.innerText(), { timeout: 30_000 }).toBe("rolling");
    const right = async () => Number(await Live.screen().getAttribute("data-to"));
    for (let turn = 0; turn < 2; turn += 1) {
      const before = await right();
      await expect.poll(right).toBeGreaterThan(before);
    }
    // One drags to what was before, and one click follows again.
    const box = await Live.screen().boundingBox();
    const middle = (box?.y ?? 0) + (box?.height ?? 0) / 4;
    await bench.page.mouse.move((box?.x ?? 0) + 100, middle);
    await bench.page.mouse.down();
    await bench.page.mouse.move((box?.x ?? 0) + 300, middle);
    await bench.page.mouse.up();
    await bench.results.getByRole("button", { name: "Follow", exact: true }).click();
    const followed = await right();
    await expect.poll(right).toBeGreaterThan(followed);
    await Live.top("Stop").click();
    await Live.top("Live").waitFor();
  });

  it("goes back through what a stopped live run kept, and sets the next as it was", async () => {
    await Live.begun("stopped");
    await Live.press("more time per division");
    await expect.poll(async () => (await Live.shape())[0]).toBe(5e-3);
    // The last look comes late: the screen still moves after Stop, and one goes back only from where it stands.
    await bench.page.route("**/*", async (route) => {
      if ((route.request().postData() ?? "").includes("scope_trigger")) {
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
      await route.continue();
    });
    await Live.top("Stop").click();
    await bench.results.getByRole("button", { name: "Earlier", exact: true }).waitFor();
    const stopped = await Live.from();
    const [, end = ""] = /t = ([^,]+)/.exec(await bench.results.getByLabel("Simulated time").innerText()) ?? [];
    expect((Quantity.read(end) ?? 0) - stopped).toBeLessThan(1e-2);
    await Live.press("Earlier");
    await expect.poll(() => Live.from()).toBeCloseTo(stopped - 2.5e-3, 9);
    await bench.page.unrouteAll({ behavior: "wait" });
    await bench.page.screenshot({ path: join(tmpdir(), "volterine-scope.png") });
    const run = await Live.screen().getAttribute("data-run");
    await Live.top("Live").click();
    await expect.poll(() => Live.screen().getAttribute("data-run")).not.toBe(run);
    await expect.poll(() => Live.shape(), { timeout: 60_000 }).toEqual([5e-3, 0.5]);
    await Live.top("Stop").click();
    await Live.top("Live").waitFor();
    // Stopped, it is none of the results: the closed area leaves no clock of it behind.
    await bench.page.keyboard.press("Shift+F4");
    await expect.poll(() => bench.page.getByLabel("Simulated time").count()).toBe(0);
  });

  it("runs live with no stop time, and a run that lacks a field opens the setup there", async () => {
    await bench.newProject("stopless");
    await bench.lowPass("Sine voltage");
    const dialog = bench.page.getByRole("dialog");
    const stop = dialog.getByLabel("Stop time (s)");
    const top = (name: string) => bench.page.getByRole("banner").getByRole("button", { name, exact: true });
    // A transient that is fast and has no stop time, under a setup left on the operating point.
    await bench.page.keyboard.press("F5");
    await dialog.getByRole("radio", { name: "Transient" }).click();
    await dialog.getByRole("radio", { name: "Fast", exact: true }).click();
    await bench.enter(stop, "");
    await dialog.getByRole("radio", { name: "Operating point" }).click();
    await bench.page.keyboard.press("Escape");
    await top("Live").click();
    await bench.results.getByText("Click a wire of the drawing to see it here.").waitFor();
    await bench.settled();
    await bench.click(13, 0);
    const said = bench.results.locator(".scope-said");
    await expect.poll(() => said.innerText(), { timeout: 60_000 }).toBe("triggered");
    await top("Stop").click();
    await top("Live").waitFor();
    // Run needs the stop time: nothing starts, and the field has the words and the keys.
    await bench.page.keyboard.press("F5");
    await dialog.getByRole("radio", { name: "Transient" }).click();
    await dialog.getByRole("button", { name: "Run", exact: true }).click();
    await dialog.getByText("Say how long to simulate").waitFor();
    await expect.poll(() => stop.evaluate((field) => field === field.ownerDocument.activeElement)).toBe(true);
    expect(await bench.results.getByRole("tab").allInnerTexts()).toEqual(["Live"]);
  });
});
