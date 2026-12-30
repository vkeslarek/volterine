//! The speed of the results area in a headless Chrome: the figures of AR-41 to AR-44, printed. Chrome is not the native
//! window: its figures say what the program's own drawing costs, not what the system's web view makes of it.

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import { Bench } from "../browser/Bench";

/** The rows of the sample. */
const ROWS = 10_000_000;

/** What the system says of processes. */
class Processes {
  /** The resident memory in MB of the processes `parent` started. */
  public static children(parent: number): number {
    return readdirSync("/proc")
      .filter((name) => /^\d+$/.test(name))
      .map((name) => Processes.status(name))
      .filter((status) => status.includes(`\nPPid:\t${String(parent)}\n`))
      .reduce((sum, status) => sum + Number(/VmRSS:\s+(\d+)/.exec(status)?.[1] ?? 0) / 1024, 0);
  }

  private static status(number: string): string {
    try {
      return readFileSync(join("/proc", number, "status"), "utf8");
    } catch {
      return "";
    }
  }
}

describe("the speed of the results area", () => {
  const measured = new Bench();
  const running = new Bench();
  afterAll(async () => {
    await measured.stop();
    await running.stop();
  });

  it(`draws, zooms and pans a result of ${String(ROWS)} rows`, async () => {
    await measured.start(true, ["measure", String(ROWS)]);
    const page = await measured.open();
    await expect.poll(() => measured.output, { timeout: 500_000, interval: 500 }).toContain("\nmeasured");
    expect(measured.output).not.toContain("did not show");
    const session = await page.context().newCDPSession(page);
    const heap = await session.send("Runtime.getHeapUsage");
    console.log(measured.output.replace(/^Volterine is open at .*\n/, ""));
    console.log(`page: ${(heap.usedSize / 1e6).toFixed(0)} MB of script heap after the measure (headless Chrome)`);
    await page.screenshot({ path: join(measured.folder, "..", "volterine-speed.png") });
  });

  it("shows the first curve soon after a run, and the simulating process stays flat as rows come", async () => {
    await running.start(true);
    await running.open();
    await running.newProject("short");
    await running.lowPass("Sine voltage");
    await running.page.keyboard.press("p");
    await running.click(13, 0);
    await running.page.keyboard.press("F5");
    await running.page.getByRole("radio", { name: "Transient" }).click();
    await running.enter(running.page.getByRole("dialog").getByLabel("stop time (s)"), "2");
    await running.page.getByRole("dialog").getByRole("button", { name: "Run", exact: true }).click();
    // Looked at every frame: the slower looks of a locator would be counted as the program's time.
    const drawn = () =>
      document.querySelector(".run-state.done") !== null && document.querySelector("canvas[data-curves='1']") !== null;
    await running.page.waitForFunction(drawn, undefined, { polling: "raf", timeout: 300_000 });
    const shown = Date.now();
    const manifest = join(running.folder, "short", "target", "results", "transient", "result.json");
    const after = shown - statSync(manifest).mtimeMs;
    console.log(`AR-41 first curve after the last row of a run: at most ${after.toFixed(0)} ms (target 300 ms)`);

    await running.page.keyboard.press("F5");
    await running.enter(running.page.getByRole("dialog").getByLabel("stop time (s)"), "1000");
    // The simulator's own step: the app's, from the sine, is refused over so long a time.
    await running.more();
    await running.enter(running.page.getByRole("dialog").getByLabel("Largest step (s)"), "10");
    await running.page.getByRole("dialog").getByRole("button", { name: "Run", exact: true }).click();
    const about = running.results.locator(".results-about");
    const samples: string[] = [];
    for (let sample = 0; sample < 5; sample += 1) {
      const gaps = await running.page.evaluate(
        (span) =>
          new Promise<number[]>((done) => {
            const taken: number[] = [];
            const start = performance.now();
            let last = start;
            const frame = (now: number): void => {
              taken.push(now - last);
              last = now;
              if (now - start < span) {
                requestAnimationFrame(frame);
              } else {
                done(taken);
              }
            };
            requestAnimationFrame(frame);
          }),
        8000,
      );
      gaps.sort((one, other) => one - other);
      const late = gaps[Math.floor(gaps.length * 0.95)] ?? 0;
      console.log(`AR-42 frame time as rows come: 95th percentile ${late.toFixed(1)} ms (target 33 ms)`);
      const memory = Processes.children(running.process);
      samples.push(`${memory.toFixed(0)} MB at ${await about.innerText()}`);
    }
    await running.results.getByRole("button", { name: "Stop", exact: true }).click();
    console.log(`AR-44 memory of the simulating process as rows come:\n  ${samples.join("\n  ")}`);
  });
});
