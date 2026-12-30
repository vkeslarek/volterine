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

  it("runs until Stop with a scope worked while it goes", async () => {
    await bench.newProject("endless");
    await bench.lowPass("Sine voltage");
    await bench.page.keyboard.press("F5");
    await bench.page.getByRole("radio", { name: "Transient" }).click();
    const dialog = bench.page.getByRole("dialog");
    await dialog.getByLabel("until I press Stop").check();
    await dialog.getByRole("button", { name: "Run", exact: true }).click();
    const press = (name: string) => bench.results.getByRole("button", { name, exact: true }).click();
    const clock = bench.results.getByLabel("Simulated time");
    await clock.filter({ hasText: "kept from" }).waitFor({ timeout: 60_000 });
    await press("Add plot");
    await press("Scope");
    const screen = bench.results.getByRole("img", { name: "Scope screen" });
    const said = bench.results.locator(".scope-said");
    const from = async () => Number(await screen.getAttribute("data-from"));
    // Set by itself, it triggers and goes with the run.
    await expect.poll(() => said.innerText()).toContain("trigger at");
    const before = await from();
    await expect.poll(from).toBeGreaterThan(before);
    // Held to a pace, the run goes on and says what it reaches.
    const pace = bench.results.getByRole("combobox", { name: "Pace" });
    await pace.selectOption("0.001");
    await expect.poll(() => bench.results.locator(".pace").innerText()).toMatch(/[\d.]+ (ms|µs)\/s$/);
    await pace.selectOption("");
    await press("More time per division");
    await press("Auto-set");
    await press("Hold");
    await expect.poll(() => said.innerText()).toContain("trigger at");
    const held = await from();
    const at = await clock.innerText();
    await expect.poll(() => clock.innerText()).not.toBe(at);
    expect(await from()).toBe(held);
    // Held until the run drops its rows, it says so; let go, it is on the run again.
    await expect.poll(() => said.innerText(), { timeout: 60_000 }).toContain("no longer kept");
    await press("Run");
    await expect.poll(from).toBeGreaterThan(held);
    await press("Stop");
    await bench.results.getByText(/Stopped at .*: what came is kept/).waitFor();
    await bench.page.screenshot({ path: join(tmpdir(), "volterine-scope.png") });
  });
});
