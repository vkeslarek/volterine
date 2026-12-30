/**
 * The measure of speed a window makes of itself when the program was started for it: it opens the sample, zooms and
 * pans its plot for twenty seconds, and gives the figures to the program, which prints them and ends.
 */

import type { Json } from "../model/Json";
import type { PlotState } from "../model/Plot";
import type { Studio } from "../model/Studio";
import { AxisScale, type Range } from "./AxisScale";
import { GestureRun } from "./GestureRun";

/** Milliseconds of zooming and panning. */
const MOVING = 20_000;
/** The longest the first curves are waited for. */
const PATIENCE = 120_000;

/** What the sample holds. */
interface Order {
  readonly directory: string;
  readonly signals: number;
  /** Whether the wheel and the drag are measured, on the sheet and on a plot. */
  readonly gestures: boolean;
}

/** One measure. */
export class SpeedRun {
  /** The editor. */
  private readonly studio: Studio;

  /** A measure of `studio`. */
  public constructor(studio: Studio) {
    this.studio = studio;
  }

  /** Measures when the program asks for it; else does nothing. */
  public async run(): Promise<void> {
    const order = SpeedRun.order(await this.studio.backend.call("measure", {}));
    if (order !== undefined) {
      const lines = order.gestures
        ? await new GestureRun(this.studio).figures(order.directory)
        : await this.figures(order);
      await this.studio.backend.call("measured", { lines });
    }
  }

  /** What the program asks to be measured, when it does. */
  private static order(answer: Json): Order | undefined {
    const directory = answer.field("directory").optional((value) => value.text());
    return directory === undefined
      ? undefined
      : {
          directory,
          signals: answer.field("signals").number(),
          gestures: answer.field("gestures").optional((value) => value.boolean()) ?? false,
        };
  }

  /** The figures of the sample as lines of text. */
  private async figures(order: Order): Promise<string[]> {
    const opened = performance.now();
    this.studio.results.area({ open: true, full: true });
    await this.studio.projects.open(order.directory);
    const drawn = () => Number(SpeedRun.canvas()?.dataset["curves"] ?? "0");
    while (drawn() < order.signals) {
      if (performance.now() - opened > PATIENCE) {
        return [`The curves did not show within ${String(PATIENCE / 1000)} s.`];
      }
      await SpeedRun.frame();
    }
    const first = performance.now() - opened;
    const moved = await this.moved();
    const canvas = SpeedRun.canvas();
    return [
      `window ${String(window.innerWidth)} x ${String(window.innerHeight)} at ${String(window.devicePixelRatio)}, ` +
        `plot ${String(canvas?.width ?? 0)} x ${String(canvas?.height ?? 0)} pixels`,
      `AR-41 opening the project to the first curves: ${first.toFixed(0)} ms (target 300 ms after a run's last row)`,
      `AR-42 frame time while zooming and panning, ${String(order.signals)} curves: median ` +
        `${moved.median.toFixed(1)} ms, 95th percentile ${moved.late.toFixed(1)} ms, worst ` +
        `${moved.worst.toFixed(1)} ms (target 33 ms at the 95th)`,
      `new points from the files ${moved.fetched.toFixed(1)} times a second`,
    ];
  }

  /** Zooms in and out, pans, and looks closely, and answers what the frames took. */
  private async moved(): Promise<{ median: number; late: number; worst: number; fetched: number }> {
    const tab = this.studio.store.tab();
    const summary = tab?.results.list[0];
    const [from, to] = summary?.reach ?? [0, 1];
    const whole = new AxisScale({ from, to });
    const times: number[] = [];
    let spans = 0;
    let span = "";
    const since = performance.now();
    let before = await SpeedRun.frame();
    while (before - since < MOVING) {
      const share = (before - since) / MOVING;
      this.studio.results.change((plot: PlotState) => ({ ...plot, x: SpeedRun.view(whole, share) }));
      const now = await SpeedRun.frame();
      times.push(now - before);
      before = now;
      const fetched = SpeedRun.canvas()?.dataset["span"] ?? "";
      spans += fetched === span ? 0 : 1;
      span = fetched;
    }
    times.sort((one, other) => one - other);
    const at = (share: number) => times[Math.floor((times.length - 1) * share)] ?? Number.NaN;
    return { median: at(0.5), late: at(0.95), worst: at(1), fetched: (spans * 1000) / MOVING };
  }

  /**
   * The range looked at when `share` of the time has gone: first from the whole down to a ten-thousandth and back, then
   * a tenth moving across, then from a millionth, where single rows show.
   */
  private static view(whole: AxisScale, share: number): Range {
    const window = (middle: number, width: number): Range => ({
      from: whole.value(middle - width / 2),
      to: whole.value(middle + width / 2),
    });
    if (share < 0.4) {
      const depth = 1 - Math.abs(share / 0.2 - 1);
      return window(0.5, 10 ** (-4 * depth));
    }
    if (share < 0.7) {
      return window(0.1 + (0.8 * (share - 0.4)) / 0.3, 0.1);
    }
    const along = (share - 0.7) / 0.3;
    return window(0.3 + 0.001 * along, 10 ** (-6 + 3 * along));
  }

  /** The canvas of the curves. */
  private static canvas(): HTMLCanvasElement | null {
    return document.querySelector<HTMLCanvasElement>("canvas[data-curves]");
  }

  /** The time of the next frame. */
  private static frame(): Promise<number> {
    return new Promise((done) => requestAnimationFrame(done));
  }
}
