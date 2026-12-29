/** The bar under a plot: the whole run in small, and a window on it that is what the plot shows. */

import { AxisScale, type Range } from "../plot/AxisScale";
import { Tracks } from "../plot/Track";
import { Traces, type Trace } from "../plot/Trace";
import { Curves } from "./Curve";
import { NetValue } from "./NetValue";
import type { Spread } from "./Peaks";
import type { PlotState } from "./Plot";
import { PlotLayout, type Frame } from "./PlotLayout";
import { PlotLimits, type Extents } from "./PlotLimits";

/** What of the window is taken: all of it, or one of its ends. */
export type Grip = "window" | "from" | "to";

/** A curve of the run in small. */
export interface Small {
  readonly key: string;
  readonly colour: number;
  /** The path of an SVG. */
  readonly path: string;
}

/** The narrowest window that is drawn, as a share of the bar. */
const SLIM = 0.012;

/** The geometry of the bar. Shares go from 0 at its left to 1 at its right. */
export class RangeBar {
  /** The height of the bar in CSS pixels: that of its frame and of the curves inside it. */
  public static readonly HEIGHT = 12;

  /** The window of the view `x` on a bar of the run `whole`: its left and right ends, wide enough to take. */
  public static window(x: AxisScale, whole: Range): readonly [number, number] {
    const bar = new AxisScale(whole, x.logarithmic);
    const within = (value: number) => Math.min(1, Math.max(0, bar.share(value)));
    const [left, right] = [within(x.from), within(x.to)];
    if (right - left >= SLIM) {
      return [left, right];
    }
    const from = Math.min(1 - SLIM, Math.max(0, (left + right - SLIM) / 2));
    return [from, from + SLIM];
  }

  /**
   * The view a drag asks for: `grip` of the view `start`, taken along `by` shares of the bar of `whole`. An end never
   * passes the other.
   */
  public static dragged(grip: Grip, start: AxisScale, whole: Range, by: number): AxisScale {
    const bar = new AxisScale(whole, start.logarithmic);
    const [left, right] = [bar.share(start.from), bar.share(start.to)];
    if (grip === "window") {
      // A window on the bar stays on it; one typed beyond goes no farther.
      const held = Math.min(Math.max(1, right) - right, Math.max(Math.min(0, left) - left, by));
      return bar.between(left + held, right + held);
    }
    // An end stops before the window is too thin to take.
    const least = Math.min(right - left, SLIM);
    if (grip === "from") {
      return bar.between(Math.min(right - least, Math.max(Math.min(0, left), left + by)), right);
    }
    return bar.between(left, Math.max(left + least, Math.min(Math.max(1, right), right + by)));
  }

  /** On which sides the view `x` goes beyond the limits of the data. */
  public static beyond(x: AxisScale, limits: Range | undefined): { left: boolean; right: boolean } {
    if (limits === undefined) {
      return { left: false, right: false };
    }
    const slack = (limits.to - limits.from) * 1e-9;
    return { left: x.from < limits.from - slack, right: x.to > limits.to + slack };
  }

  /**
   * `plot` as the key `key` on the bar leaves it: an arrow moves the view by a tenth, `+` and `-` magnify and show more
   * about its middle, `Home` shows the whole run; another key leaves it.
   */
  public static keyed(plot: PlotState, x: AxisScale, key: string, data: Extents): PlotState {
    if (key === "Home") {
      return { ...plot, x: undefined };
    }
    if (key === "ArrowLeft" || key === "ArrowRight") {
      const next = x.panned(key === "ArrowLeft" ? -0.1 : 0.1);
      return RangeBar.applied(plot, x, next, "window", data);
    }
    if (key === "+" || key === "-") {
      return RangeBar.applied(plot, x, x.zoomedAt(0.5, key === "+" ? 1.6 : 1 / 1.6), "from", data);
    }
    return plot;
  }

  /** Whether `key` is one of the bar's own. */
  public static takes(key: string): boolean {
    return ["Home", "ArrowLeft", "ArrowRight", "+", "-"].includes(key);
  }

  /** The path of the arrow at the end `side` of a bar `width` wide, inside its handle: the view goes on past it. */
  public static chevron(side: "left" | "right", width: number): string {
    return side === "left" ? "M12 2l-4 4 4 4" : `M${String(width - 12)} 2l4 4-4 4`;
  }

  /** What a `data-grip` of the bar names. */
  public static grip(name: string | null): Grip | undefined {
    return (["window", "from", "to"] as const).find((each) => each === name);
  }

  /** Where the window from the share `left` to `right` of a bar `width` wide is drawn. */
  public static span(left: number, right: number, width: number): { x: number; width: number } {
    return { x: left * width, width: (right - left) * width };
  }

  /** Where the handle at the share `at` of a bar `width` wide stands, inside it. */
  public static handle(at: number, width: number): string {
    return `translate(${String(Math.min(width - 2, Math.max(2, at * width)))}, 0)`;
  }

  /** The view `start` moved so that its middle is at the share `at` of the bar. */
  public static centred(start: AxisScale, whole: Range, at: number): AxisScale {
    const [left, right] = RangeBar.window(start, whole);
    return RangeBar.dragged("window", start, whole, at - (left + right) / 2);
  }

  /** `plot` showing `next`, which a drag of `grip` asks of the view `start`, held within reach of the data. */
  public static applied(plot: PlotState, start: AxisScale, next: AxisScale, grip: Grip, data: Extents): PlotState {
    const { from, to } = PlotLimits.held(start, next, data.x, grip === "window" ? "pan" : "zoom");
    return { ...plot, x: { from, to } };
  }

  /**
   * The curves of `frame` in small over the run `whole`, each on the height of its values without their peaks: what
   * shows its shape.
   */
  public static curves(
    frame: Frame | undefined,
    traces: ReadonlyMap<number, Trace>,
    spreads: ReadonlyMap<number, Spread>,
    whole: AxisScale,
    width: number,
  ): Small[] {
    return (frame?.drawn ?? []).flatMap((drawn): Small[] => {
      const fetched = traces.get(drawn.column);
      if (frame === undefined || fetched === undefined) {
        return [];
      }
      const shown = (value: number) => PlotLayout.shown(drawn.shownAs, value);
      const states = drawn.shownAs === "track" ? drawn.signal.states : undefined;
      const trace =
        states === undefined
          ? Traces.mapped(fetched, shown)
          : RangeBar.numbers(fetched, states, drawn.signal.bits ?? 1);
      const spread = states === undefined ? spreads.get(drawn.column) : undefined;
      const [low, high] = Traces.reach(trace, whole);
      const body = spread === undefined ? [low, high] : [shown(spread.lower), shown(spread.upper)];
      const [from = low, to = high] = body;
      const within = { from: Number.isFinite(from) ? from : low, to };
      const path = RangeBar.path(trace, whole, within, width, RangeBar.HEIGHT);
      return [{ key: Curves.key(drawn.curve), colour: drawn.curve.colour, path }];
    });
  }

  /** What the wires of a track hold as its numbers, with none where one holds neither 0 nor 1; of a bit its line. */
  private static numbers(trace: Trace, states: readonly string[], bits: number): Trace {
    if (bits === 1) {
      return Tracks.line(trace, states);
    }
    // The states of 0 and 1 keep the order of the numbers, so that least stays least.
    return Traces.mapped(trace, (value) => {
      const held = NetValue.held(states, bits, value);
      return typeof held === "number" ? held : Number.NaN;
    });
  }

  /**
   * The curve of `trace` in a box `width` by `height` over the run `whole`, its values from `within` over the height:
   * the path of an SVG, a stroke from the greatest to the least of each place. A value that is no number breaks it.
   */
  public static path(trace: Trace, whole: AxisScale, within: Range, width: number, height: number): string {
    const scale = AxisScale.around(within.from, within.to);
    const down = (value: number) => ((1 - Math.min(1, Math.max(0, scale.share(value)))) * (height - 2) + 1).toFixed(1);
    const across = (at: number) => (whole.share(at) * width).toFixed(1);
    if (trace.kind === "samples") {
      const usable = (place: number) => Number.isFinite(trace.y[place]);
      return [...trace.x]
        .map((at, place) =>
          usable(place) ? `${usable(place - 1) ? "L" : "M"}${across(at)} ${down(trace.y[place] ?? Number.NaN)}` : "",
        )
        .join("");
    }
    const { from, to, logarithmic } = trace.span;
    const span = new AxisScale({ from, to }, logarithmic);
    const count = trace.least.length;
    return [...trace.greatest]
      .flatMap((greatest, place) => {
        const least = trace.least[place] ?? Number.NaN;
        if (!Number.isFinite(greatest) || !Number.isFinite(least)) {
          return [];
        }
        return [`M${across(span.value((place + 0.5) / count))} ${down(greatest)}V${down(least)}h1`];
      })
      .join("");
  }
}
