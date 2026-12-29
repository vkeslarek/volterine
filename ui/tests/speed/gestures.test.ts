/**
 * The measure of the gestures of a board: three plots of two curves each over a long transient, and what the wheel, a
 * drag, the pointer and the bar of the whole run take from the hand's event to the picture. It prints and judges no time.
 */

import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import type { Page } from "playwright-core";
import { afterAll, it } from "vitest";

import { Json } from "../../src/model/Json";
import { Bench } from "../browser/Bench";
import { PageProbe, Report } from "./PageProbe";

const bench = new Bench();
const ROWS = Number(process.env["SPEED_ROWS"] ?? "10000000");
let sample = "";

afterAll(async () => {
  await bench.stop();
  if (sample !== "") {
    rmSync(dirname(sample), { recursive: true, force: true });
  }
});

/** The sample as the measure has it. */
class Sample {
  /** The board of the sample with its six curves on three linked plots, one under the other. */
  public static threePlots(file: string): void {
    const board = new Json(JSON.parse(readFileSync(file, "utf8")));
    const [first] = board.field("plots").list((plot) => plot);
    const curves = first?.field("curves").list((curve) => curve.value()) ?? [];
    const plots = [0, 1, 2].map((place) => ({
      ...(first?.record((field) => field.value()) ?? {}),
      id: place + 1,
      linked: true,
      curves: curves.slice(2 * place, 2 * place + 2),
      place: { column: 0, row: 6 * place, width: 12, height: 6 },
    }));
    const whole = board.record((field) => field.value());
    writeFileSync(file, JSON.stringify({ ...whole, plots }));
  }

  /** Opens the sample in a page of its own, by its folder. */
  public static async open(page: Page): Promise<void> {
    await page.getByRole("button", { name: "Open", exact: true }).click();
    await page.getByRole("dialog").getByRole("textbox").first().fill(sample);
    await page.getByRole("dialog").getByRole("button", { name: "Open", exact: true }).click();
  }
}

it(`measures the gestures of three plots over ${String(ROWS)} rows`, async () => {
  await bench.start(true, ["measure", String(ROWS)]);
  const first = await bench.open("light", 1440, 900);
  let done: () => void = () => undefined;
  const measured = new Promise<void>((resolve) => {
    done = resolve;
  });
  await first.route("**/call", async (route) => {
    const name = new Json(route.request().postDataJSON()).field("name").text();
    if (name === "measured") {
      await route.fulfill({ json: {} });
      done();
      return;
    }
    const response = await route.fetch();
    if (name === "measure") {
      sample = new Json(await response.json()).field("directory").text();
    }
    await route.fulfill({ response });
  });
  // The first answer may have gone before the route stood: the page is loaded again under it.
  await first.reload();
  await measured;
  await first.keyboard.press("Control+s");
  await first.waitForTimeout(1500);
  Sample.threePlots(join(sample, "plots.json"));

  await first.unrouteAll({ behavior: "ignoreErrors" });
  await first.route("**/call", async (route) => {
    const name = new Json(route.request().postDataJSON()).field("name").text();
    await (name === "measure" ? route.fulfill({ json: {} }) : route.continue());
  });
  await first.addInitScript(PageProbe.install);
  await first.reload();
  await first.getByRole("button", { name: "Open", exact: true }).waitFor();
  await Sample.open(first);
  const probe = new PageProbe(first);
  const full = first.getByRole("button", { name: /whole window/i });
  if ((await first.locator("canvas[data-curves]").count()) < 3 && (await full.count()) > 0) {
    await full.first().click();
  }
  await first.locator("canvas[data-curves]").nth(2).waitFor();
  await probe.quiet();
  await first.screenshot({ path: process.env["SPEED_SHOT"] ?? "/var/tmp/volterine-gestures.png" });

  const session = await first.context().newCDPSession(first);
  const report = new Report(ROWS);
  await report.run(probe, session, bench.process);
  console.log(report.text());
});
