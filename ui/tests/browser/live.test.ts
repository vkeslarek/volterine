//! The fast mode with a real pointer: a transient is run precisely, then fast; its result is marked, says what it did
//! not check, shows its first short pulse, and is run precisely once without moving the switch.

import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { Bench } from "./Bench";

const bench = new Bench();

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
    await bench.enter(bench.page.getByRole("dialog").getByLabel("smallest detail (s)"), "5u");
    expect(await bench.run("Transient")).toContain("Done");
    await mark.filter({ hasText: "Fast · 5 µs" }).click();
    const panel = bench.page.getByRole("dialog", { name: "What a fast run did not check" });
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
    await bench.enter(bench.page.getByRole("dialog").getByLabel("stop time (s)"), "20");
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

  it("runs live on a scope worked while it goes, until Stop", async () => {
    await bench.newProject("continuous");
    await bench.lowPass("Sine voltage");
    const top = (name: string) => bench.page.getByRole("banner").getByRole("button", { name, exact: true });
    const press = (name: string) => bench.results.getByRole("button", { name, exact: true }).click();
    await top("Live").click();
    // With no probe, a click on a wire gives the channel.
    await bench.results.getByText("Click a wire of the drawing to see it here.").waitFor();
    await bench.click(13, 0);
    const screen = bench.results.getByRole("img", { name: "Scope screen" });
    const said = bench.results.locator(".scope-said");
    const read = async (name: string) => Number(await screen.getAttribute(`data-${name}`));
    await expect.poll(() => said.innerText(), { timeout: 60_000 }).toBe("triggered");
    // Auto-set chose the time: two periods of 1 kHz.
    await expect.poll(async () => (await read("to")) - (await read("from"))).toBeCloseTo(2e-3, 9);
    // A sweep replaces the one before and the wave stands: the trigger stays in the middle of a screen that does not grow.
    const shape = async () => {
      // Read at one instant: the screen moves between one reading and the next.
      const [from = 0, to = 0, fired = 0] = await screen.evaluate((each) =>
        ["from", "to", "fired"].map((name) => Number(each.getAttribute(`data-${name}`))),
      );
      return [Number((to - from).toPrecision(6)), Number(((fired - from) / (to - from)).toPrecision(6))];
    };
    const [wide, middle] = await shape();
    expect(middle).toBe(0.5);
    const before = await read("from");
    await expect.poll(() => read("from")).toBeGreaterThan(before);
    expect(await shape()).toEqual([wide, middle]);
    expect(await bench.results.getByRole("tab").allInnerTexts()).toEqual(["Live"]);
    const pace = bench.results.getByRole("combobox", { name: "Pace" });
    await pace.selectOption("0.001");
    await expect.poll(() => bench.results.locator(".pace").innerText()).toMatch(/[\d.]+ (ms|µs)\/s$/);
    await pace.selectOption("");
    await press("more time per division");
    const chosen = 5e-3;
    await expect.poll(async () => (await shape())[0]).toBe(chosen);
    await press("Hold");
    const held = await read("from");
    const clock = bench.results.getByLabel("Simulated time");
    const at = await clock.innerText();
    await expect.poll(() => clock.innerText()).not.toBe(at);
    expect(await read("from")).toBe(held);
    await press("Follow");
    await expect.poll(() => read("from")).toBeGreaterThan(held);
    await top("Stop").click();
    await top("Live").waitFor();
    // Stopped, the screen stays and one goes back through what was kept.
    const stopped = await read("from");
    await press("Earlier");
    await expect.poll(() => read("from")).toBeLessThan(stopped);
    await bench.page.screenshot({ path: join(tmpdir(), "volterine-scope.png") });
    // The next live run is set as this one was.
    await top("Live").click();
    await expect.poll(() => said.innerText(), { timeout: 60_000 }).toBe("triggered");
    expect((await shape())[0]).toBe(chosen);
    await top("Stop").click();
    await top("Live").waitFor();
    // Stopped, it is none of the results: the closed area leaves no clock of it behind.
    await bench.page.keyboard.press("Shift+F4");
    await expect.poll(() => bench.page.getByLabel("Simulated time").count()).toBe(0);
  });

  it("runs live with no stop time, and a run that lacks a field opens the setup there", async () => {
    await bench.newProject("stopless");
    await bench.lowPass("Sine voltage");
    const dialog = bench.page.getByRole("dialog");
    const stop = dialog.getByLabel("stop time (s)");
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
