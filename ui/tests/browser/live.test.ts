//! The fast mode with a real pointer: a transient is run precisely, then fast; its result is marked, says what it did
//! not check, shows its first short pulse, and is run precisely once without moving the switch.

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
  });
});
