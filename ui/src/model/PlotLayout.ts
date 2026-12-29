/** Where the panes, axes and curves of a plot are: what is drawn, computed from what was fetched. */

import { Family } from "./Family";
import { AxisScale } from "../plot/AxisScale";
import type { Box, CurvePicture, Ink, PanePicture, Picture, Side, SidePicture } from "../plot/Picture";
import { Traces, type Trace } from "../plot/Trace";
import type { Curve } from "./Curve";
import { Legend } from "./Legend";
import type { PlotState } from "./Plot";
import type { ResultSummary, Signal } from "./ResultAnswers";
import type { Subjects } from "./Subjects";

/** The pane of a plot: one for curves, or the magnitude and the phase of a Bode plot. */
export type PaneKind = "curves" | "magnitude" | "phase";

/** One curve as a pane draws it: the column it reads and the axis. */
export interface Drawn {
  readonly curve: Curve;
  /** What the curve is called now. */
  readonly name: string;
  readonly signal: Signal;
  readonly column: number;
  readonly side: Side;
  readonly unit: string;
  /** How its values are shown: as magnitudes turned into decibels, or as they are. */
  readonly shownAs: PaneKind;
}

/** What a pane holds before anything is fetched. */
export interface Frame {
  readonly kind: PaneKind;
  readonly box: Box;
  readonly drawn: readonly Drawn[];
  /** The unit of each axis. */
  readonly units: Readonly<Record<Side, string | undefined>>;
}

/** The room around the frames, in CSS pixels. */
const MARGIN = { left: 58, right: 14, axis: 54, top: 18, bottom: 24, between: 30 } as const;

/** The least height of a frame, in CSS pixels. */
const LEAST = 60;

/** The size of the buttons of one axis. */
const TOOLS = { width: 54, height: 18 } as const;

/** Pixels between two ticks, about. */
const ACROSS = 90;
const DOWN = 34;

/** The unit of decibels and of degrees. */
export const DECIBELS = "dB";
export const DEGREES = "°";

/** A curve with the name and the signal it has now. */
type Shown = Pick<Drawn, "curve" | "name" | "signal">;

/** Building the layout of a plot. */
export class PlotLayout {
  /** The panes of a plot of `plotted` curves over `summary` in an area of `width` by `height`. */
  public static frames(
    plot: Pick<PlotState, "curves" | "wrapped">,
    summary: ResultSummary,
    width: number,
    height: number,
    subjects: Subjects,
  ): Frame[] {
    // Each curve is named as the legend names it: the readout and the values at the pointer read it from here.
    const shown = Legend.each(plot.curves, summary.signals, subjects).flatMap(({ curve, name, signal }) =>
      signal === undefined ? [] : [{ curve, name, signal }],
    );
    const bode = summary.signals.some((signal) => signal.phase !== undefined);
    const panes: { kind: PaneKind; drawn: Drawn[] }[] = bode
      ? [
          { kind: "magnitude", drawn: shown.flatMap((each) => PlotLayout.magnitude(each)) },
          { kind: "phase", drawn: shown.flatMap((each) => PlotLayout.phase(each, plot.wrapped)) },
        ]
      : [{ kind: "curves", drawn: PlotLayout.sided(shown) }];
    const two = panes.some((pane) => pane.drawn.some((drawn) => drawn.side === "right"));
    const across = Math.max(1, width - MARGIN.left - (two ? MARGIN.axis : MARGIN.right));
    const free = Math.max(2, height - MARGIN.top - MARGIN.bottom - MARGIN.between * (panes.length - 1));
    let top = MARGIN.top;
    return panes.map((pane, place) => {
      const share = panes.length === 1 ? 1 : place === 0 ? 0.58 : 0.42;
      // Each frame of two keeps its least height; the second takes what the first leaves of it.
      const lower = Math.max(LEAST, Math.floor(free * 0.42));
      const shared = place === 0 ? Math.max(LEAST, Math.min(Math.floor(free * share), free - LEAST)) : lower;
      const height = panes.length === 1 ? Math.max(1, Math.floor(free)) : shared;
      const box = { left: MARGIN.left, top, width: across, height };
      top += box.height + MARGIN.between;
      const unitOf = (side: Side) => pane.drawn.find((drawn) => drawn.side === side)?.unit;
      const fallback = pane.kind === "phase" ? DEGREES : pane.kind === "magnitude" ? DECIBELS : undefined;
      return { ...pane, box, units: { left: unitOf("left") ?? fallback, right: unitOf("right") } };
    });
  }

  /** The height an area needs for `panes` frames of the least height. */
  public static needed(panes: number): number {
    return MARGIN.top + MARGIN.bottom + MARGIN.between * (panes - 1) + LEAST * panes;
  }

  /** The frames of the panes at `places`, as boxes of the page. */
  public static boxes(panes: readonly PanePicture[], places: readonly number[]) {
    return places.flatMap((place) => {
      const box = panes[place]?.box;
      return box === undefined ? [] : [{ place, style: box }];
    });
  }

  /** The vertical axes of the panes, each with the place over its end where its buttons stand. */
  public static axisEnds(panes: readonly PanePicture[]) {
    return panes.flatMap((view) => {
      const { box, left, right } = view;
      const top = box.top - TOOLS.height;
      const ends = [{ view, side: "left" as const, name: left.title || "the values", place: { left: box.left, top } }];
      if (right === undefined) {
        return ends;
      }
      const place = { left: box.left + box.width - TOOLS.width, top };
      return [...ends, { view, side: "right" as const, name: right.title, place }];
    });
  }

  /** The range of the scale that the plot shows. */
  public static across(plot: Pick<PlotState, "x" | "logarithmicX">, summary: ResultSummary): AxisScale {
    const logarithmic = plot.logarithmicX ?? summary.scale?.logarithmic ?? false;
    if (plot.x !== undefined) {
      return new AxisScale(plot.x, logarithmic);
    }
    const [from, to] = summary.reach ?? [0, 1];
    if (to > from) {
      return new AxisScale({ from, to }, logarithmic);
    }
    return AxisScale.around(from, to);
  }

  /** The columns the panes read, once each. */
  public static columns(frames: readonly Frame[]): number[] {
    return [...new Set(frames.flatMap((frame) => frame.drawn.map((drawn) => drawn.column)))];
  }

  /** The column a curve is written from: what its wires hold when they have states, else the one that is drawn. */
  public static told(drawn: Pick<Drawn, "column" | "signal">): number {
    return drawn.signal.coded ?? drawn.column;
  }

  /** The columns a place of the scale is read at: those drawn and those written from. */
  public static read(frames: readonly Frame[]): number[] {
    const told = frames.flatMap((frame) => frame.drawn.map((drawn) => PlotLayout.told(drawn)));
    return [...new Set([...PlotLayout.columns(frames), ...told])];
  }

  /** The value a column of a pane shows for a value of the file: a magnitude of zero is `-Infinity` decibels. */
  public static shown(kind: PaneKind, value: number): number {
    if (kind !== "magnitude") {
      return value;
    }
    return 20 * Math.log10(value);
  }

  /** The panes with their curves as they are drawn, from the traces fetched, by column. */
  public static panes(
    plot: PlotState,
    summary: ResultSummary,
    frames: readonly Frame[],
    traces: ReadonlyMap<number, Trace>,
    colours: readonly string[],
  ): PanePicture[] {
    const x = PlotLayout.across(plot, summary);
    const varied = new Map(summary.signals.map((signal) => [signal.column, signal.varied]));
    const shown = frames.flatMap((frame) => frame.drawn.map((drawn) => drawn.column));
    const ends = Family.ends(summary.signals.filter((signal) => shown.includes(signal.column)));
    return frames.map((frame, place) => {
      const curves = frame.drawn.flatMap((drawn): CurvePicture[] => {
        const trace = traces.get(drawn.column);
        if (trace === undefined) {
          return [];
        }
        const mapped = Traces.mapped(trace, (value) => PlotLayout.shown(drawn.shownAs, value));
        const value = varied.get(drawn.column);
        // A family is told by its scale, from the first colour to the second; any other curve by its own.
        const colour =
          value === undefined || ends === undefined
            ? (colours[drawn.curve.colour % colours.length] ?? "gray")
            : Family.colour(value, ends, colours[1] ?? "gray", colours[0] ?? "gray");
        return [{ trace: mapped, side: drawn.side, colour }];
      });
      const axis = (side: Side): SidePicture | undefined => {
        const unit = frame.units[side];
        if (unit === undefined && side === "right") {
          return undefined;
        }
        const scale = PlotLayout.along(
          plot,
          unit ?? "",
          curves.filter((curve) => curve.side === side),
          x,
        );
        const ticks = scale.ticks(Math.max(3, Math.floor(frame.box.height / DOWN)));
        return { scale, ticks, title: unit ?? "" };
      };
      const right = axis("right");
      return {
        box: frame.box,
        x,
        ticks: x.ticks(Math.max(2, Math.floor(frame.box.width / ACROSS))),
        labelled: place === frames.length - 1,
        left: axis("left") ?? { scale: AxisScale.around(0, 0), ticks: [], title: "" },
        right,
        curves,
      };
    });
  }

  /** The whole picture. */
  public static picture(
    panes: readonly PanePicture[],
    size: readonly [number, number],
    ratio: number,
    ink: Ink,
  ): Picture {
    const [width, height] = size;
    return { width, height, ratio, panes, ink };
  }

  /** The vertical range of the unit `unit`: the person's, else around what shows. */
  private static along(plot: PlotState, unit: string, curves: readonly CurvePicture[], x: AxisScale): AxisScale {
    const logarithmic = plot.logarithmicY.includes(unit);
    const given = plot.y[unit];
    if (given !== undefined) {
      return new AxisScale(given, logarithmic);
    }
    const reaches = curves.map((curve) => Traces.reach(curve.trace, x));
    const least = Math.min(...reaches.map(([low]) => low));
    const greatest = Math.max(...reaches.map(([, high]) => high));
    return AxisScale.around(least, greatest, logarithmic);
  }

  /**
   * The magnitude of a curve of an AC sweep, in decibels. A real curve computed from others is shown as it is: in
   * decibels on their axis, in another unit on the right one; degrees belong with the phases.
   */
  private static magnitude(each: Shown): Drawn[] {
    const { phase, column, unit } = each.signal;
    if (phase !== undefined) {
      return [{ ...each, column, side: "left", unit: DECIBELS, shownAs: "magnitude" }];
    }
    const side = unit === DECIBELS ? "left" : "right";
    return unit === DEGREES ? [] : [{ ...each, column, side, unit, shownAs: "curves" }];
  }

  /** The phase of a curve of an AC sweep. */
  private static phase(each: Shown, wrapped: boolean): Drawn[] {
    const column = (wrapped ? each.signal.phase : each.signal.unwrapped) ?? each.signal.column;
    const real = each.signal.phase === undefined && each.signal.unit !== DEGREES;
    return real ? [] : [{ ...each, column, side: "left", unit: DEGREES, shownAs: "curves" }];
  }

  /** Curves of one pane: the first unit on the left, volts before amperes, any other on the right. */
  private static sided(shown: readonly Shown[]): Drawn[] {
    const units = shown.map((each) => each.signal.unit);
    const first = units.includes("V") ? "V" : units[0];
    return shown.map((each) => ({
      ...each,
      column: each.signal.column,
      side: each.signal.unit === first ? "left" : "right",
      unit: each.signal.unit,
      shownAs: "curves",
    }));
  }
}
