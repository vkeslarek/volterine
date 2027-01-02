//! How the interface looks, read from the page: the two heights of a control, its states, what the engine no longer
//! draws, what closes a menu, and the places of each surface. One project is run once; the rest is looked at.

import { join } from "node:path";
import { tmpdir } from "node:os";

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { Bench } from "./Bench";

const bench = new Bench();

/** What these tests read of the page. */
class Look {
  /** Each button, field and choice in sight that is not 22 or 28 px tall, or is a sign alone and not square. */
  public static offScale(): Promise<string[]> {
    return bench.page.evaluate(() => {
      const aside = ".item, .part, .axis-tools button, .link, .part-link, [hidden], .file-button input";
      const found: string[] = [];
      for (const each of document.querySelectorAll<HTMLElement>(
        "button, input:not([type=checkbox]):not([type=radio]), select",
      )) {
        const { width, height } = each.getBoundingClientRect();
        if (height === 0 || each.matches(aside) || getComputedStyle(each).visibility === "hidden") {
          continue;
        }
        const name = `${each.tagName} ${each.className} ${each.getAttribute("aria-label") ?? each.textContent}`;
        const tall = Math.round(height);
        const sign = each.tagName === "BUTTON" && each.textContent.trim() === "";
        if ((tall !== 22 && tall !== 28) || (sign && Math.round(width) !== tall)) {
          found.push(`${name}: ${String(Math.round(width))} x ${String(tall)}`);
        }
      }
      return found;
    });
  }
}

describe("the look of the interface", () => {
  beforeAll(async () => {
    await bench.start();
    await bench.open();
    // Before a project: no strip of tabs, and what needs a sheet is off.
    expect(await bench.page.getByRole("tablist", { name: "Open projects" }).count()).toBe(0);
    expect(await bench.part("Resistor").isDisabled()).toBe(true);
    expect(await bench.page.locator(".supply-row button:enabled, .quick-bar button:enabled").count()).toBe(0);
    await bench.newProject("looked");
    await bench.lowPass("Sine voltage");
    await bench.page.keyboard.press("p");
    await bench.click(15, 3);
    expect(await bench.run("Transient")).toContain("Done");
    await bench.results.locator(".legend li").first().waitFor();
  });
  afterAll(async () => {
    await bench.stop();
  });
  afterEach(async (context) => {
    if (context.task.result?.state === "fail") {
      await bench.page.screenshot({ path: join(tmpdir(), "volterine-fail-look.png") });
    }
  });

  it("gives every button, field and choice one of two heights", async () => {
    expect(await Look.offScale()).toEqual([]);
    await bench.page.keyboard.press("F5");
    await bench.page.getByRole("dialog").waitFor();
    expect(await Look.offScale()).toEqual([]);
    await bench.page.keyboard.press("Escape");
  });

  it("draws its own ticks, searches and marks, and gives what is chosen one look", async () => {
    const drawn = await bench.page.evaluate(() =>
      [...document.querySelectorAll("input[type=checkbox], input[type=search], progress, summary")].map((each) =>
        each.tagName === "SUMMARY" ? getComputedStyle(each).listStyleType : getComputedStyle(each).appearance,
      ),
    );
    expect(new Set(drawn)).toEqual(new Set(["none"]));
    const looks = await bench.page.evaluate(() =>
      [".tool-row [aria-pressed=true]", ".result-tab.front", ".values-switch [aria-checked=true]"].map((selector) => {
        const style = getComputedStyle(document.querySelector(selector) ?? document.body);
        return `${style.backgroundColor} ${style.borderTopColor}`;
      }),
    );
    expect(new Set(looks).size).toBe(1);
  });

  it("closes what it opened on Escape and on a press of the sheet, and places it inside the window", async () => {
    const { page, results } = bench;
    const sheet = () => page.mouse.click(300, 120);
    const opens: readonly [string, () => Promise<void>][] = [
      ["Add plot", () => results.getByRole("button", { name: "Add plot" }).click()],
      ["Export", () => results.getByRole("button", { name: "Export" }).click()],
      ["Expression", () => results.getByRole("button", { name: "Expression" }).click()],
      ["axis", () => results.getByRole("application", { name: "Plot" }).dblclick({ position: { x: 12, y: 60 } })],
      ["tab", () => results.getByRole("tab").first().click({ button: "right" })],
      ["part", () => page.mouse.click(300, 120, { button: "right" })],
    ];
    const shown = page.locator(".menu, .popover, .axis-editor");
    for (const [name, open] of opens) {
      for (const close of [() => page.keyboard.press("Escape"), sheet]) {
        await open();
        await expect.poll(() => shown.count(), { message: name }).toBe(1);
        const inside = await shown.evaluate((each) => {
          const { left, top, right, bottom } = each.getBoundingClientRect();
          return left >= 0 && top >= 0 && right <= window.innerWidth && bottom <= window.innerHeight;
        });
        expect(inside, name).toBe(true);
        await close();
        await expect.poll(() => shown.count(), { message: name }).toBe(0);
      }
    }
    // What the keys were in is gone: the button that opened it has them again.
    for (const name of ["Export", "Add plot"]) {
      await results.getByRole("button", { name }).focus();
      for (const key of ["Enter", "Tab", "Escape"]) {
        await page.keyboard.press(key);
      }
      expect(await page.evaluate(() => document.activeElement?.textContent)).toBe(name);
    }
  });

  it("writes its words as words: no tick or type in sight, and every label with a capital", async () => {
    const text = await bench.page.locator("body").innerText();
    expect(text).not.toMatch(/`|::/);
    await bench.page.keyboard.press("F5");
    const dialog = bench.page.getByRole("dialog");
    for (const analysis of await dialog
      .getByRole("radio")
      .filter({ hasNotText: /^(Precise|Fast)$/ })
      .all()) {
      await analysis.click();
      const labels = await dialog.locator(".field > span:first-child, legend").allInnerTexts();
      expect(labels.filter((label) => label !== "" && label[0] !== label[0]?.toUpperCase())).toEqual([]);
      expect(await dialog.innerText()).not.toMatch(/Default: |`|::/);
    }
    await bench.page.keyboard.press("Escape");
  });

  it("breaks no name of a part inside a word", async () => {
    await bench.page.getByRole("button", { name: "Passive" }).waitFor();
    const broken = await bench.page.evaluate(() =>
      [...document.querySelectorAll(".part > span")].flatMap((name) => {
        const text = name.firstChild;
        return [...name.textContent.matchAll(/[^\s-]+/g)]
          .filter((word) => {
            const range = document.createRange();
            range.setStart(text ?? name, word.index);
            range.setEnd(text ?? name, word.index + word[0].length);
            return range.getClientRects().length > 1;
          })
          .map((word) => word[0]);
      }),
    );
    expect(broken).toEqual([]);
  });

  it("keeps the run dialog's places over its ten analyses, each saying what it gives", async () => {
    await bench.page.keyboard.press("F5");
    const dialog = bench.page.getByRole("dialog");
    const places = new Set<string>();
    for (const analysis of await dialog.locator(".analyses [role=radio]").all()) {
      await analysis.click();
      expect(await dialog.locator(".run-values > .hint").first().innerText()).toMatch(/\.$/);
      const run = await dialog.getByRole("button", { name: "Run", exact: true }).boundingBox();
      const list = await dialog.locator(".analyses").boundingBox();
      places.add(`${String(run?.x)} ${String(run?.y)} ${String(list?.width)}`);
    }
    expect([...places]).toEqual([expect.stringMatching(/ 184$/)]);
    await bench.page.keyboard.press("Escape");
  });

  it("keeps the name of what is edited at the top while the params scroll", async () => {
    await bench.page.keyboard.press("Escape");
    await bench.page.locator(".placed[data-name=R1]").first().click({ force: true });
    const body = bench.page.locator(".properties-body");
    await body.getByRole("button", { name: /^All parameters/ }).click();
    const name = body.getByLabel("Name", { exact: true });
    const before = await name.boundingBox();
    await body.evaluate((each) => {
      each.scrollTop = each.scrollHeight;
    });
    expect((await name.boundingBox())?.y).toBe(before?.y);
    await bench.page.keyboard.press("Escape");
  });

  it("keeps the results head one row, the front tab in sight, and a clock only where there is time", async () => {
    await bench.newProject("tabbed");
    await bench.lowPass("Sine voltage");
    await bench.run("Transient");
    const head = bench.page.locator(".results-head");
    const clock = bench.results.getByLabel("Simulated time");
    expect(await clock.count()).toBe(1);
    const height = (await head.boundingBox())?.height;
    await bench.run("AC");
    // Over the whole window the board holds the plots of the tab in front and no other's.
    await bench.page.keyboard.press("F4");
    await bench.results.getByRole("region", { name: "AC plot" }).waitFor();
    expect(await bench.results.getByRole("region", { name: / plot$/ }).count()).toBe(1);
    await bench.page.keyboard.press("F4");
    await bench.run("Operating point");
    expect(await clock.count()).toBe(0);
    // The smallest window holds every command of the bar.
    await bench.page.setViewportSize({ width: 960, height: 600 });
    const about = await bench.page.getByRole("button", { name: "About Volterine" }).boundingBox();
    expect((about?.x ?? 960) + (about?.width ?? 0)).toBeLessThanOrEqual(960);
    await bench.page.setViewportSize({ width: 640, height: 700 });
    const front = bench.results.getByRole("tab", { selected: true });
    await expect
      .poll(() =>
        front.evaluate((tab) => {
          const row = tab.closest("[role=tablist]")?.getBoundingClientRect();
          const at = tab.getBoundingClientRect();
          return row !== undefined && at.left >= row.left - 1 && at.right <= row.right + 1;
        }),
      )
      .toBe(true);
    expect((await head.boundingBox())?.height).toBe(height);
    await bench.page.setViewportSize({ width: 1360, height: 860 });
  });

  it("keeps a table of an analysis as wide as what it holds, a number and its unit in one cell", async () => {
    await bench.newProject("tabled");
    await bench.lowPass("Sine voltage");
    await bench.page.keyboard.press("p");
    await bench.click(15, 3);
    await bench.page.keyboard.press("Escape");
    await bench.run("Transfer function");
    const table = bench.results.locator("table.analysis");
    await table.waitFor();
    const area = (await bench.results.boundingBox())?.width ?? 0;
    expect((await table.boundingBox())?.width).toBeLessThan(area / 2);
    expect(await table.locator("th").count()).toBe(2);
    expect(await table.locator("td", { hasText: "Ω" }).first().innerText()).toMatch(/\d \S?Ω$/);
    expect(await bench.results.getByRole("button", { name: "Export" }).count()).toBe(1);
  });

  it("draws the scope as a plot is drawn, its controls in labelled rows", async () => {
    await bench.newProject("scoped");
    await bench.lowPass("Sine voltage");
    await bench.page.getByRole("button", { name: "Live", exact: true }).click();
    await bench.results.getByText("Click a wire of the drawing to see it here.").waitFor();
    await bench.settled();
    await bench.click(13, 0);
    await bench.results.locator(".scope-screen .level").waitFor({ state: "attached", timeout: 60_000 });
    // The tab in front has the one look of what is chosen, as that of a result has.
    const live = bench.results.getByRole("tab", { name: "Live" });
    expect(await live.evaluate((each) => getComputedStyle(each).fontWeight)).toBe("600");
    const panel = bench.results.locator(".scope-panel");
    const labels = panel.locator(".scope-label");
    expect(await labels.allTextContents()).toEqual(["Time", "Screen", "Trigger", "Pace", "Channels"]);
    const lefts = await labels.evaluateAll((all) => all.map((each) => each.getBoundingClientRect().left));
    expect(new Set(lefts).size).toBe(1);
    const heights = await panel
      .locator("button:visible, select")
      .evaluateAll((all) => all.map((each) => each.getBoundingClientRect().height));
    expect(new Set(heights)).toEqual(new Set([22]));
    const stroke = (name: string) =>
      bench.results
        .locator(`.scope-screen ${name}`)
        .first()
        .evaluate((each) => getComputedStyle(each).stroke);
    const border = await bench.results.locator(".scope-screen").evaluate((each) => getComputedStyle(each).borderColor);
    expect(await stroke(".grid")).toBe(border);
    // A long message moves no row under the trigger's.
    const under = async () => (await labels.last().boundingBox())?.y;
    const stood = await under();
    const more = panel.getByRole("button", { name: "more time per division" });
    const per = panel.getByText("/div").first();
    for (let turn = 0; turn < 20 && (await per.innerText()) !== "1 s/div"; turn += 1) {
      await more.click();
    }
    await expect.poll(() => panel.locator(".scope-said").innerText()).toContain("Filling this screen");
    expect(await under()).toBe(stood);
    await bench.page.getByRole("button", { name: "Stop", exact: true }).click();
  });
});
