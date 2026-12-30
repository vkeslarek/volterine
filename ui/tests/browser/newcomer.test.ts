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
    // A ground put a step under an open end takes it.
    await bench.page.getByRole("button", { name: "Ground", exact: true }).first().click();
    await bench.click(3, 1);
    await bench.page.keyboard.press("Escape");
    await expect.poll(() => footer.innerText()).toMatch(/^1 problem: /);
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

  it("finds its projects again when the page is opened anew, and lists them on the welcome", async () => {
    await bench.page.keyboard.press("Escape");
    await bench.page.keyboard.press("Control+s");
    await bench.page.reload();
    const tabs = bench.page.getByRole("tab");
    await expect.poll(() => tabs.allInnerTexts()).toEqual(["first", "moved"]);
    for (const name of ["moved", "first"]) {
      // The drawing of `first` was not saved: when its tab shows, what the page handed over as it left is offered.
      // A browser may drop that last request, so the offer is answered when it is there.
      const offered = bench.page.getByRole("dialog").getByRole("button", { name: "Leave it" });
      if ((await offered.count()) > 0) {
        await offered.click();
      }
      await bench.page.getByRole("button", { name: `Close ${name}` }).click();
      const unsaved = bench.page.getByRole("dialog").getByRole("button", { name: /Discard|without saving/i });
      if ((await unsaved.count()) > 0) {
        await unsaved.click();
      }
    }
    const last = bench.page.getByRole("list", { name: "Last projects" }).getByRole("button");
    await expect.poll(() => last.allInnerTexts()).toHaveLength(2);
  });
});
