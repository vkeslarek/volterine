//! A newcomer's first circuit: what a person who does not know the program meets, one step after another.

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { Bench } from "./Bench";

const bench = new Bench();

describe("a newcomer's first circuit", () => {
  beforeAll(async () => {
    await bench.start();
    await bench.open();
  });
  afterAll(async () => {
    await bench.stop();
  });

  it("counts the places at fault in quiet ink, and lists them when the count is pressed", async () => {
    await bench.newProject("first");
    await bench.place("Resistor", 0, 0);
    const footer = bench.page.locator(".status .problems");
    // Two open ends and no ground.
    await expect.poll(() => footer.innerText()).toMatch(/^3 problems: /);
    expect(await footer.getAttribute("class")).toBe("problems");
    await bench.click(0, 0);
    await footer.click();
    const listed = bench.page.locator(".properties").locator("#problems-list .fault-item");
    await expect.poll(() => listed.count()).toBe(3);
  });

  it("is told before an AC run that nothing moves it, and takes the offered stimulus", async () => {
    await bench.newProject("moved");
    await bench.place("Pulse voltage", 0, 0);
    await bench.page.getByRole("button", { name: "Run", exact: true }).click();
    const dialog = bench.page.getByRole("dialog");
    await dialog.getByRole("radio", { name: "AC" }).click();
    await dialog.getByRole("checkbox", { name: "Run AC" }).check();
    await dialog.getByRole("button", { name: "Use V1 as the stimulus, 1 V" }).click();
    await expect.poll(() => dialog.locator(".before-run").count()).toBe(0);
  });
});
