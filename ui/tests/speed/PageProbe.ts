/** What a page of Volterine is asked to remember of its own requests and drawings, and the figures of gestures. */

import { readFileSync } from "node:fs";

import type { CDPSession, Page } from "playwright-core";

/** One thing the page saw: a hand's event, a request or a drawing. */
export interface Seen {
  readonly kind: "input" | "asked" | "answered" | "drawn";
  readonly at: number;
  readonly name: string;
  readonly headers?: number;
  readonly bytes?: number;
}

/** The record a page keeps. */
interface Recording {
  log: Seen[];
  pending: number;
}

declare global {
  interface Window {
    probed: Recording;
  }
}

/** The record of one page. */
export class PageProbe {
  public readonly page: Page;

  public constructor(page: Page) {
    this.page = page;
  }

  /** Runs in the page before its own scripts. */
  public static readonly install = (): void => {
    const probed: Recording = { log: [], pending: 0 };
    window.probed = probed;
    for (const kind of ["wheel", "pointermove", "pointerup", "pointerdown"]) {
      window.addEventListener(kind, (event) => probed.log.push({ kind: "input", at: event.timeStamp, name: kind }), {
        capture: true,
        passive: true,
      });
    }
    const real = window.fetch.bind(window);
    window.fetch = async (resource, init) => {
      const text = typeof init?.body === "string" ? init.body : "";
      const name = /"name":"(\w+)"/.exec(text)?.[1] ?? "file";
      const at = performance.now();
      probed.pending += 1;
      probed.log.push({ kind: "asked", at, name });
      const response = await real(resource, init);
      const headers = performance.now();
      const body = await response.arrayBuffer();
      probed.pending -= 1;
      probed.log.push({ kind: "answered", at: performance.now(), name, headers: headers - at, bytes: body.byteLength });
      return new Response(body, { status: response.status, headers: response.headers });
    };
    new MutationObserver((changes) => {
      for (const change of changes) {
        const canvas = change.target;
        if (!(canvas instanceof HTMLCanvasElement)) {
          continue;
        }
        const card = canvas.closest("[data-card]")?.getAttribute("data-card") ?? "";
        probed.log.push({ kind: "drawn", at: performance.now(), name: `${card} ${canvas.dataset["span"] ?? ""}` });
      }
    }).observe(document, { subtree: true, attributeFilter: ["data-span"] });
  };

  /** Waits until nothing was asked or drawn for a while. */
  public async quiet(still = 150): Promise<void> {
    let before = -1;
    for (;;) {
      const { length, pending } = await this.page.evaluate(() => ({
        length: window.probed.log.length,
        pending: window.probed.pending,
      }));
      if (pending === 0 && length === before) {
        return;
      }
      before = length;
      await this.page.waitForTimeout(still);
    }
  }

  public async forget(): Promise<void> {
    await this.page.evaluate(() => {
      window.probed.log = [];
    });
  }

  public async log(): Promise<Seen[]> {
    return this.page.evaluate(() => window.probed.log);
  }
}

/** The figures of the gestures. */
export class Report {
  private readonly lines: string[] = [];

  public constructor(rows: number) {
    this.lines.push(`Gestures, ${String(rows)} rows, 3 plots of 2 curves; ms as median / worst`);
  }

  public text(): string {
    return this.lines.join("\n");
  }

  public async run(probe: PageProbe, session: CDPSession, server: number): Promise<void> {
    const box = await probe.page.locator(".plot-surface svg").first().boundingBox();
    const [left, top, width, height] = [box?.x ?? 0, box?.y ?? 0, box?.width ?? 0, box?.height ?? 0];
    const middle: [number, number] = [left + width / 2, top + height / 2];
    const mouse = probe.page.mouse;
    await mouse.move(...middle);
    await probe.quiet();

    await this.steps(probe, "wheel in, one notch", 16, async () => mouse.wheel(0, -120));
    await this.steps(probe, "wheel out, one notch", 8, async () => mouse.wheel(0, 120));

    await mouse.down({ button: "middle" });
    let x = middle[0];
    await this.steps(probe, "drag, one move", 20, async () => mouse.move((x += 9), middle[1]));
    await mouse.up({ button: "middle" });
    await probe.quiet();

    await this.stream(probe, session, server, "drag, a move each 16 ms", async () => {
      await mouse.move(...middle);
      await mouse.down({ button: "middle" });
      for (let move = 1; move <= 60; move += 1) {
        await mouse.move(middle[0] + move * 5, middle[1]);
        await probe.page.waitForTimeout(16);
      }
      await mouse.up({ button: "middle" });
    });
    await this.stream(probe, session, server, "wheel, a notch each 30 ms", async () => {
      await mouse.move(...middle);
      for (let notch = 0; notch < 30; notch += 1) {
        await mouse.wheel(0, notch < 15 ? -120 : 120);
        await probe.page.waitForTimeout(30);
      }
    });
    await this.stream(probe, session, server, "pointer over a plot", async () => {
      for (let move = 0; move < 40; move += 1) {
        await mouse.move(left + 100 + move * 8, top + height / 2);
        await probe.page.waitForTimeout(16);
      }
    });
    const bar = await probe.page.locator(".run-bar .run-bar-window").first().boundingBox();
    await this.stream(probe, session, server, "bar of the whole run", async () => {
      const at: [number, number] = [(bar?.x ?? 0) + (bar?.width ?? 0) / 2, (bar?.y ?? 0) + 10];
      await mouse.move(...at);
      await mouse.down();
      for (let move = 1; move <= 40; move += 1) {
        await mouse.move(at[0] + move * 4, at[1]);
        await probe.page.waitForTimeout(16);
      }
      await mouse.up();
    });
    await this.cursor(probe, session, server, middle);
  }

  /** Both cursors stood, and one dragged along the plot. */
  public async cursor(probe: PageProbe, session: CDPSession, server: number, middle: [number, number]): Promise<void> {
    const mouse = probe.page.mouse;
    await mouse.move(middle[0] + 100, middle[1]);
    await probe.page.keyboard.press("b");
    await mouse.move(...middle);
    await probe.page.keyboard.press("a");
    await probe.quiet();
    await this.stream(probe, session, server, "drag of a cursor", async () => {
      await mouse.move(...middle);
      await mouse.down();
      for (let move = 1; move <= 40; move += 1) {
        await mouse.move(middle[0] - move * 5, middle[1]);
        await probe.page.waitForTimeout(16);
      }
      await mouse.up();
    });
    const card = probe.page.locator(".card").first();
    for (const measured of ["mean", "maximum"]) {
      await card.getByRole("button", { name: /^Measure the curve out1/ }).click();
      await card
        .getByRole("combobox", { name: /^Measure out1/ })
        .first()
        .selectOption(measured);
    }
    for (const between of await card.getByTitle("Over what lies between A and B").all()) {
      await between.click();
    }
    await probe.quiet(500);
    await this.stream(probe, session, server, "drag of a cursor, two measures between", async () => {
      await mouse.move(middle[0] - 200, middle[1]);
      await mouse.down();
      for (let move = 1; move <= 40; move += 1) {
        await mouse.move(middle[0] - 200 + move * 5, middle[1]);
        await probe.page.waitForTimeout(16);
      }
      await mouse.up();
    });
  }

  /** One gesture at a time, each left to end: the first drawing after the event and the last. */
  private async steps(probe: PageProbe, name: string, count: number, hand: () => Promise<void>): Promise<void> {
    const first: number[] = [];
    const last: number[] = [];
    const core: number[] = [];
    const decode: number[] = [];
    let asked = 0;
    let drawn = 0;
    for (let step = 0; step < count; step += 1) {
      await probe.forget();
      await hand();
      await probe.page.waitForTimeout(40);
      await probe.quiet(100);
      const log = await probe.log();
      const input = log.find((seen) => seen.kind === "input")?.at ?? Number.NaN;
      const draws = log.filter((seen) => seen.kind === "drawn");
      first.push((draws[0]?.at ?? Number.NaN) - input);
      last.push((draws.at(-1)?.at ?? Number.NaN) - input);
      const answers = log.filter((seen) => seen.kind === "answered");
      core.push(answers.reduce((sum, seen) => sum + (seen.headers ?? 0), 0));
      asked += log.filter((seen) => seen.kind === "asked").length;
      drawn += draws.length;
      decode.push(answers.reduce((sum, seen) => sum + (seen.bytes ?? 0), 0) / 1000);
    }
    this.lines.push(
      `${name}: first picture ${Report.spread(first)}, last ${Report.spread(last)}, core+send ${Report.spread(core)}, ` +
        `${Report.spread(decode)} kB; a step asks ${(asked / count).toFixed(1)}, draws ${(drawn / count).toFixed(1)}`,
    );
  }

  /** A gesture that goes on: how long each event waits for a drawing, what is asked, and where the page's time goes. */
  private async stream(
    probe: PageProbe,
    session: CDPSession,
    server: number,
    name: string,
    hand: () => Promise<void>,
  ): Promise<void> {
    await probe.quiet();
    await probe.forget();
    await session.send("Profiler.enable");
    await session.send("Profiler.setSamplingInterval", { interval: 500 });
    await session.send("Profiler.start");
    const busy = Report.ticks(server);
    await session.send("Performance.enable");
    const before = await Report.metrics(session);
    await hand();
    await probe.quiet();
    const spent = (Report.ticks(server) - busy) * 10;
    const after = await Report.metrics(session);
    const grown = ["ScriptDuration", "LayoutDuration", "RecalcStyleDuration", "TaskDuration", "LayoutCount"];
    this.lines.push(
      `    page: ${grown.map((each) => `${each} ${(((after.get(each) ?? 0) - (before.get(each) ?? 0)) * (each === "LayoutCount" ? 1 : 1000)).toFixed(0)}`).join(", ")}`,
    );
    const { profile } = await session.send("Profiler.stop");
    const log = await probe.log();
    const inputs = log.filter((seen) => seen.kind === "input");
    const draws = log.filter((seen) => seen.kind === "drawn");
    const waits = inputs.flatMap((input) => {
      const next = draws.find((draw) => draw.at >= input.at);
      return next === undefined ? [] : [next.at - input.at];
    });
    const asked = new Map<string, number[]>();
    for (const seen of log) {
      if (seen.kind === "answered") {
        asked.set(seen.name, [...(asked.get(seen.name) ?? []), seen.headers ?? 0]);
      }
    }
    const end = Math.max(...draws.map((draw) => draw.at)) - (inputs.at(-1)?.at ?? 0);
    this.lines.push(
      `${name}: ${String(inputs.length)} events, ${String(draws.length)} drawings; event to drawing ${Report.spread(waits)}; ` +
        `settled ${end.toFixed(0)} after the last; core busy ${spent.toFixed(0)}; ` +
        [...asked].map(([what, times]) => `${what} x${String(times.length)} (${Report.spread(times)})`).join(", "),
    );
    const own = new Map<string, number>();
    const byId = new Map(profile.nodes.map((node) => [node.id, node]));
    for (const [place, id] of (profile.samples ?? []).entries()) {
      const frame = byId.get(id)?.callFrame;
      const label = frame === undefined ? "?" : `${frame.functionName || "(anonymous)"}:${String(frame.lineNumber)}`;
      own.set(label, (own.get(label) ?? 0) + (profile.timeDeltas?.[place] ?? 0) / 1000);
    }
    const top = [...own]
      .filter(([label]) => !label.startsWith("(idle)"))
      .sort((one, other) => other[1] - one[1])
      .slice(0, 14);
    const total = [...own].filter(([label]) => !label.startsWith("(idle)")).reduce((sum, each) => sum + each[1], 0);
    const parent = new Map(profile.nodes.flatMap((node) => (node.children ?? []).map((child) => [child, node.id])));
    const within = new Map<string, number>();
    for (const [place, id] of (profile.samples ?? []).entries()) {
      const named = new Set<string>();
      for (let each: number | undefined = id; each !== undefined; each = parent.get(each)) {
        named.add(byId.get(each)?.callFrame.functionName ?? "");
      }
      for (const name of named) {
        within.set(name, (within.get(name) ?? 0) + (profile.timeDeltas?.[place] ?? 0) / 1000);
      }
    }
    const parts = [
      "performWorkOnRoot",
      "renderRootSync",
      "commitRoot",
      "flushPassiveEffects",
      "draw",
      "panes",
      "window",
    ];
    this.lines.push(`    within: ${parts.map((each) => `${each} ${(within.get(each) ?? 0).toFixed(0)}`).join(", ")}`);
    const shares = [...within]
      .filter(([label]) => /^[A-Z]|^use[A-Z]/.test(label))
      .sort((one, other) => other[1] - one[1])
      .slice(0, 45);
    this.lines.push(`    components: ${shares.map(([label, ms]) => `${label} ${ms.toFixed(0)}`).join(", ")}`);
    this.lines.push(
      `    page busy ${total.toFixed(0)}: ${top.map(([label, ms]) => `${label} ${ms.toFixed(0)}`).join(", ")}`,
    );
  }

  /** What the browser counts of the page. */
  private static async metrics(session: CDPSession): Promise<Map<string, number>> {
    const { metrics } = await session.send("Performance.getMetrics");
    return new Map(metrics.map((each) => [each.name, each.value]));
  }

  /** The median and the worst of some milliseconds. */
  private static spread(values: readonly number[]): string {
    const sorted = [...values].sort((one, other) => one - other);
    const middle = sorted[Math.floor((sorted.length - 1) / 2)] ?? Number.NaN;
    return `${middle.toFixed(0)} / ${(sorted.at(-1) ?? Number.NaN).toFixed(0)}`;
  }

  /** The processor ticks of a process so far, of ten milliseconds each. */
  private static ticks(process: number): number {
    const fields =
      readFileSync(`/proc/${String(process)}/stat`, "utf8")
        .split(") ")[1]
        ?.split(" ") ?? [];
    return Number(fields[11] ?? 0) + Number(fields[12] ?? 0);
  }
}
