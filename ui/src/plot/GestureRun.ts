/**
 * The measure of the gestures in a window: the program turns its own wheel and drags on a full sheet and on a plot, then
 * writes down what a person's wheel sends, and how long the frames after each event took.
 */

import type { PlotState } from "../model/Plot";
import type { Studio } from "../model/Studio";
import { SHEET_LAYERED } from "../model/SheetLayer";
import { Wheel } from "../model/WheelTurn";
import { AxisScale } from "./AxisScale";

/** Milliseconds of each gesture the program makes. */
const EACH = 5_000;
/** Milliseconds a person has to turn the wheel. */
const HAND = 30_000;
/** The most events of a person's wheel that are written down. */
const MOST_EVENTS = 1_500;

/** One gesture of the program: what it does at its step of a place. */
type Step = (place: number) => void;

/** One measure. */
export class GestureRun {
  /** The editor. */
  private readonly studio: Studio;

  /** A measure of `studio`. */
  public constructor(studio: Studio) {
    this.studio = studio;
  }

  /** The figures of the project in `directory` as lines of text. */
  public async figures(directory: string): Promise<string[]> {
    this.studio.results.area({ open: false, full: false });
    await this.studio.projects.open(directory);
    await GestureRun.wait(2_000);
    const lines = [...GestureRun.machine(), GestureRun.said("at rest", await this.timed(() => undefined))];
    this.studio.editing.fit();
    // Both ways of the sheet, so that one run on a person's machine tells which to keep.
    for (const layered of [false, true]) {
      this.studio.store.set({ layered });
      await GestureRun.wait(1_000);
      const way = layered ? "moved as a layer" : "painted anew";
      lines.push(GestureRun.said(`sheet ${way}, wheel`, await this.timed(GestureRun.turning(".sheet"))));
      lines.push(GestureRun.said(`sheet ${way}, drag`, await this.timed(this.sheetDrag())));
      this.studio.pointing.up([300, 300]);
    }
    this.studio.store.set({ layered: SHEET_LAYERED });
    this.studio.results.area({ open: true, full: true });
    await GestureRun.wait(2_000);
    const all = this.studio.store.tab()?.results.board.cards[0]?.curves ?? [];
    for (const curves of [all.slice(0, 1), all]) {
      this.studio.results.change((plot: PlotState) => ({ ...plot, curves }));
      await GestureRun.wait(1_000);
      const many = `plot of ${String(curves.length)}`;
      lines.push(GestureRun.said(`${many}, wheel`, await this.timed(GestureRun.turning(".plot-surface"))));
      lines.push(GestureRun.said(`${many}, range moved`, await this.timed(this.plotMove())));
    }
    this.studio.results.area({ open: true, full: false });
    await GestureRun.wait(1_000);
    lines.push(...(await GestureRun.hand()));
    return lines;
  }

  /** What draws, and how large. */
  private static machine(): string[] {
    const gl = document.createElement("canvas").getContext("webgl");
    const named = gl?.getExtension("WEBGL_debug_renderer_info");
    const renderer = gl === null ? "none" : String(gl.getParameter(named?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER));
    return [
      navigator.userAgent,
      `window ${String(window.innerWidth)} x ${String(window.innerHeight)} at ${String(window.devicePixelRatio)}; ` +
        `a notch is taken as ${Wheel.notch(navigator.userAgent, window.innerHeight).toFixed(0)} px`,
      `WebGL renderer: ${renderer}`,
    ];
  }

  /** Turns the wheel over the element `selector` finds, a notch a frame, ten in and ten out. */
  private static turning(selector: string): Step {
    return (place) => {
      const element = document.querySelector(selector);
      if (element === null) {
        return;
      }
      const box = element.getBoundingClientRect();
      const notch = Wheel.notch(navigator.userAgent, window.innerHeight);
      element.dispatchEvent(
        new WheelEvent("wheel", {
          deltaY: place % 20 < 10 ? -notch : notch,
          clientX: box.left + box.width / 2,
          clientY: box.top + box.height / 2,
          bubbles: true,
          cancelable: true,
        }),
      );
    };
  }

  /** Drags the sheet to and fro. */
  private sheetDrag(): Step {
    this.studio.pointing.down({ screen: [300, 300], button: 1, control: false, shift: false });
    return (place) => {
      this.studio.pointing.move([300 + 5 * Math.abs((place % 80) - 40), 300]);
    };
  }

  /** Moves a tenth of the run across the plot. */
  private plotMove(): Step {
    const [from, to] = this.studio.store.tab()?.results.list[0]?.reach ?? [0, 1];
    const whole = new AxisScale({ from, to });
    return (place) => {
      const middle = 0.1 + 0.8 * ((place % 300) / 300);
      const x = { from: whole.value(middle - 0.05), to: whole.value(middle + 0.05) };
      this.studio.results.change((plot: PlotState) => ({ ...plot, x }));
    };
  }

  /** The times between frames while `step` is made once a frame, sorted. */
  private async timed(step: Step): Promise<number[]> {
    const times: number[] = [];
    const since = await GestureRun.frame();
    let before = since;
    for (let place = 0; before - since < EACH; place += 1) {
      step(place);
      const now = await GestureRun.frame();
      times.push(now - before);
      before = now;
    }
    return times.sort((one, other) => one - other);
  }

  /** The line of the sorted frame times of the gesture `name`. */
  private static said(name: string, times: readonly number[]): string {
    const at = (share: number) => (times[Math.floor((times.length - 1) * share)] ?? Number.NaN).toFixed(1);
    return `${name}: ${String(times.length)} frames, median ${at(0.5)} ms, 95th ${at(0.95)} ms, worst ${at(1)} ms`;
  }

  /** Writes down each turn of a person's wheel and the two frames after it. */
  private static async hand(): Promise<string[]> {
    const banner = document.body.appendChild(document.createElement("div"));
    banner.style.cssText =
      "position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:99;pointer-events:none;" +
      "padding:8px 16px;border-radius:6px;background:#b04f1a;color:#fff;font-size:16px";
    const lines: string[] = [];
    let last = performance.now();
    const written = (event: WheelEvent): void => {
      const at = performance.now();
      const since = at - last;
      last = at;
      const over = event.target instanceof Element && event.target.closest(".sheet") !== null ? "sheet" : "results";
      void GestureRun.frame().then(async () => {
        const first = performance.now() - at;
        await GestureRun.frame();
        if (lines.length < MOST_EVENTS) {
          lines.push(
            [over, since.toFixed(1), event.deltaX, event.deltaY, event.deltaMode, Number(event.ctrlKey)]
              .concat(first.toFixed(1), (performance.now() - at).toFixed(1))
              .join(" "),
          );
        }
      });
    };
    window.addEventListener("wheel", written, { capture: true, passive: true });
    for (let left = HAND / 1_000; left > 0; left -= 1) {
      banner.textContent = `Turn the wheel over the sheet and over a plot, slowly then fast: ${String(left)} s`;
      await GestureRun.wait(1_000);
    }
    window.removeEventListener("wheel", written, { capture: true });
    banner.remove();
    return [
      "a person's wheel: over, ms since the last, deltaX, deltaY, deltaMode, ctrl, ms to frame 1, to frame 2",
    ].concat(lines);
  }

  /** The time of the next frame. */
  private static frame(): Promise<number> {
    return new Promise((done) => requestAnimationFrame(done));
  }

  /** `milliseconds` of rest. */
  private static wait(milliseconds: number): Promise<void> {
    return new Promise((done) => setTimeout(done, milliseconds));
  }
}
