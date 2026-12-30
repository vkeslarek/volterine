/** Where the panes, axes and curves of a plot are: what is drawn, computed from what was fetched. */

import { Fast } from "./Fast";
import { FastWords, type FastMark } from "./FastWords";
import { Family } from "./Family";
import { AxisScale, type Range } from "../plot/AxisScale";
import type { Box, CurvePicture, Ink, PanePicture, Picture, Side, SidePicture } from "../plot/Picture";
import { Traces, type Trace } from "../plot/Trace";
import { Curves, type Curve } from "./Curve";
import { Legend } from "./Legend";
import { Levels } from "./Levels";
import { Tracks } from "../plot/Track";
import type { PlotState } from "./Plot";
import type { ResultSummary, Signal } from "./ResultAnswers";
import type { Subjects } from "./Subjects";

/** The pane of a plot: one for curves, the magnitude and the phase of a Bode plot, or the track of a digital signal. */
export type PaneKind = "curves" | "magnitude" | "phase" | "track";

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
const MARGIN = { left: 58, right: 14, axis: 54, top: 16, bottom: 16, between: 30 } as const;

/** The heights of the lines of the results area around the drawing, and the border of a plot, in CSS pixels. */
const ROWS = { head: 28, tools: 24, legend: 22, bar: 19, border: 3 } as const;

/** The width of a letter of the name of a track, about, and the room around it. */
const LETTER = 6.6;
const ROOM = 12;

/** The least height of a frame, in CSS pixels. */
const LEAST = 60;

/** The height of a track and the room over it. */
const TRACK = { height: 22, between: 6 } as const;

/** The vertical range of the track of a bit: 0 and 1 stand inside its frame. */
const LEVEL = { from: -0.2, to: 1.2 } as const;

/** The size of the buttons of one axis. */
const TOOLS = { width: 54, height: 14 } as const;

/** Pixels between two ticks, about. */
const ACROSS = 90;
const DOWN = 34;

/** The unit of decibels and of degrees. */
export const DECIBELS = "dB";
export const DEGREES = "°";

/** A curve with the name and the signal it has now. */
type Shown = Pick<Drawn, "curve" | "name" | "signal">;

/** The name of an axis whose curves have no unit. */
const UNITLESS = "signal";

/** The most the two axes of a pane may cover together, in times what each covers, to be drawn as one. */
const ALIKE = 2;

/** What of a plot the panes are drawn from, the curves aside. */
export type Ranges = Pick<PlotState, "x" | "logarithmicX" | "y" | "logarithmicY">;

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
    const found = Legend.each(plot.curves, summary.signals, subjects).flatMap(({ curve, name, signal }) =>
      signal === undefined ? [] : [{ curve, name, signal }],
    );
    const shown = found.filter((each) => each.signal.bits === undefined);
    const digital = found.filter((each) => each.signal.bits !== undefined);
    const bode = summary.signals.some((signal) => signal.phase !== undefined);
    const panes: { kind: PaneKind; drawn: Drawn[] }[] = bode
      ? [
          { kind: "magnitude", drawn: shown.flatMap((each) => PlotLayout.magnitude(each)) },
          { kind: "phase", drawn: shown.flatMap((each) => PlotLayout.phase(each, plot.wrapped)) },
        ]
      : [{ kind: "curves", drawn: PlotLayout.sided(shown) }];
    // Tracks alone take the whole plot: there is no pane of curves over them.
    if (digital.length > 0 && shown.length === 0) {
      panes.length = 0;
    }
    const two = panes.some((pane) => pane.drawn.some((drawn) => drawn.side === "right"));
    // The names of the tracks stand left of them, whole: the frames give them the room, up to half of the plot.
    const names = Math.max(0, ...digital.map(({ name }) => Math.ceil(name.length * LETTER) + ROOM));
    const left = Math.max(MARGIN.left, Math.min(names, Math.floor(width / 2)));
    const across = Math.max(1, width - left - (two ? MARGIN.axis : MARGIN.right));
    const under = digital.length * (TRACK.height + TRACK.between);
    const free = Math.max(2, height - MARGIN.top - MARGIN.bottom - MARGIN.between * (panes.length - 1) - under);
    let top = MARGIN.top;
    const curved = panes.map((pane, place) => {
      const share = panes.length === 1 ? 1 : place === 0 ? 0.58 : 0.42;
      // Each frame of two keeps its least height; the second takes what the first leaves of it.
      const lower = Math.max(LEAST, Math.floor(free * 0.42));
      const shared = place === 0 ? Math.max(LEAST, Math.min(Math.floor(free * share), free - LEAST)) : lower;
      const height = panes.length === 1 ? Math.max(1, Math.floor(free)) : shared;
      const box = { left, top, width: across, height };
      top += box.height + MARGIN.between;
      const unitOf = (side: Side) => pane.drawn.find((drawn) => drawn.side === side)?.unit;
      const fallback = pane.kind === "phase" ? DEGREES : pane.kind === "magnitude" ? DECIBELS : undefined;
      return { ...pane, box, units: { left: unitOf("left") ?? fallback, right: unitOf("right") } };
    });
    // The first track stands close under the curves: they are read against each other.
    const below = curved.length === 0 ? top : top - MARGIN.between + TRACK.between;
    const tracks = digital.map(({ curve, name, signal }, place): Frame => {
      const box = {
        left,
        top: below + place * (TRACK.height + TRACK.between),
        width: across,
        height: TRACK.height,
      };
      // A track is drawn and read from what its wires hold, which a signal with states keeps apart from its number.
      const column = signal.coded ?? signal.column;
      const drawn = { curve, name, signal, column, side: "left" as const, unit: "" };
      const units = { left: undefined, right: undefined };
      return { kind: "track", box, drawn: [{ ...drawn, shownAs: "track" }], units };
    });
    return [...curved, ...tracks];
  }

  /** The heights of the lines around the drawing, as the theme takes them. */
  public static rows(): Record<`--${string}`, string> {
    return {
      "--head-row": `${String(ROWS.head)}px`,
      "--tools-row": `${String(ROWS.tools)}px`,
      "--legend-row": `${String(ROWS.legend)}px`,
      "--bar-row": `${String(ROWS.bar)}px`,
    };
  }

  /** The height the drawing of one plot has in a results area of height `area`: what the lines around it leave. */
  public static room(area: number): number {
    return area - ROWS.head - ROWS.tools - ROWS.legend - ROWS.bar - ROWS.border;
  }

  /** The height an area needs for `frames`, each pane of curves at its least. */
  public static needed(frames: readonly Pick<Frame, "kind">[]): number {
    const tracks = frames.filter((frame) => frame.kind === "track").length;
    const curved = frames.length - tracks;
    const panes = curved === 0 ? 0 : MARGIN.between * (curved - 1) + LEAST * curved;
    return MARGIN.top + MARGIN.bottom + panes + tracks * (TRACK.height + TRACK.between);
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
    const curved = panes.filter((pane) => pane.track === undefined);
    return curved.flatMap((view) => {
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
    // While a run goes the axis is the whole run asked for, and the curve grows into it.
    const [from, to] = summary.span ?? summary.reach ?? [0, 1];
    if (to > from) {
      return new AxisScale({ from, to }, logarithmic);
    }
    return AxisScale.around(from, to);
  }

  /** The window of a plot that follows its run: the width it had, its right end at the last row; none for another. */
  public static followed(
    plot: Pick<PlotState, "x" | "follow">,
    summary: Pick<ResultSummary, "reach">,
  ): Range | undefined {
    const { x, follow } = plot;
    const [, last] = summary.reach ?? [];
    return x === undefined || x !== follow || last === undefined
      ? undefined
      : { from: last - (x.to - x.from), to: last };
  }

  /** The columns the panes read, once each. */
  public static columns(frames: readonly Frame[]): number[] {
    return [...new Set(frames.flatMap((frame) => frame.drawn.map((drawn) => drawn.column)))];
  }

  /** The value a column of a pane shows for a value of the file: a magnitude of zero is `-Infinity` decibels. */
  public static shown(kind: PaneKind, value: number): number {
    if (kind !== "magnitude") {
      return value;
    }
    return 20 * Math.log10(value);
  }

  /**
   * The panes with their curves as they are drawn, from the traces fetched, by column. Of the plot only the ranges are
   * read, so that a cursor moved leaves the panes as they are.
   */
  public static panes(
    plot: Ranges,
    summary: ResultSummary,
    frames: readonly Frame[],
    traces: ReadonlyMap<number, Trace>,
    colours: readonly string[],
    level = "gray",
  ): PanePicture[] {
    const x = PlotLayout.across(plot, summary);
    const varied = new Map(summary.signals.map((signal) => [signal.column, signal.varied]));
    const shown = frames.flatMap((frame) => frame.drawn.map((drawn) => drawn.column));
    const ends = Family.ends(summary.signals.filter((signal) => shown.includes(signal.column)));
    return frames.map((frame, place) => {
      const shared = {
        box: frame.box,
        x,
        ticks: x.ticks(Math.max(2, Math.floor(frame.box.width / ACROSS)), summary.scale?.unit),
        labelled: place === frames.length - 1,
      };
      const [digital] = frame.kind === "track" ? frame.drawn : [];
      if (digital !== undefined) {
        const { signal, curve, name } = digital;
        const bits = signal.bits ?? 1;
        const trace = traces.get(digital.column);
        const track = {
          name,
          bits,
          states: signal.states,
          colour: level,
          trace,
          written: (value: number) => Levels.written(value, bits, curve.form, signal.states),
        };
        // A bit is a line at two heights; a bus is drawn from its stretches.
        const held = trace === undefined ? undefined : Tracks.stepped(trace);
        const line = held === undefined || signal.states === undefined ? held : Tracks.line(held, signal.states);
        const lines = bits === 1 && line !== undefined ? [{ trace: line, side: "left" as const, colour: level }] : [];
        const left = { scale: new AxisScale(LEVEL, false), ticks: [], unit: "", title: "" };
        return { ...shared, left, right: undefined, curves: lines, track };
      }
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
      const scaled = (side: Side) =>
        PlotLayout.along(
          plot,
          frame.units[side] ?? "",
          curves.filter((curve) => curve.side === side),
          x,
        );
      const two = frame.units.right !== undefined;
      const [leftward, rightward] = PlotLayout.agreeing(plot, frame.units, [
        scaled("left"),
        two ? scaled("right") : undefined,
      ]);
      const axis = (side: Side, scale: AxisScale): SidePicture => {
        const unit = frame.units[side];
        const ticks = scale.ticks(Math.max(3, Math.floor(frame.box.height / DOWN)));
        return { scale, ticks, unit: unit ?? "", title: unit === "" ? UNITLESS : (unit ?? "") };
      };
      const right = rightward === undefined ? undefined : axis("right", rightward);
      return { ...shared, left: axis("left", leftward), right, curves };
    });
  }

  /** The side each curve is read on, by the key of the curve, in a pane that has two axes. */
  public static sides(frames: readonly Pick<Frame, "drawn" | "units">[]): Map<string, Side> {
    const two = frames.filter((frame) => frame.units.right !== undefined);
    return new Map(two.flatMap((frame) => frame.drawn.map((drawn) => [Curves.key(drawn.curve), drawn.side])));
  }

  /** The title of the axis each curve is read on, by the key of the curve, in a pane that has two axes. */
  public static axes(frames: readonly Pick<Frame, "drawn" | "units">[]): Map<string, string> {
    const two = frames.filter((frame) => frame.units.right !== undefined);
    return new Map(
      two.flatMap((frame) =>
        frame.drawn.map((drawn) => {
          const unit = frame.units[drawn.side] ?? "";
          return [Curves.key(drawn.curve), unit === "" ? UNITLESS : unit];
        }),
      ),
    );
  }

  /**
   * The two scales of a pane as they are drawn: one for both when neither was set by the person and they cover
   * stretches of one size in one place, so that equal values stand at one height.
   */
  private static agreeing(
    plot: Ranges,
    units: Frame["units"],
    [left, right]: [AxisScale, AxisScale | undefined],
  ): [AxisScale, AxisScale | undefined] {
    const given = [units.left, units.right].some((unit) => unit !== undefined && plot.y[unit] !== undefined);
    if (right === undefined || given || left.logarithmic || right.logarithmic) {
      return [left, right];
    }
    const from = Math.min(left.from, right.from);
    const to = Math.max(left.to, right.to);
    const alike = to - from <= ALIKE * Math.min(left.to - left.from, right.to - right.from);
    const both = new AxisScale({ from, to });
    return alike ? [both, both] : [left, right];
  }

  /** The whole picture. */
  public static picture(
    panes: readonly PanePicture[],
    size: readonly [number, number],
    ratio: number,
    ink: Ink,
    fast?: FastMark,
  ): Picture {
    const [width, height] = size;
    const plain = { width, height, ratio, panes, ink };
    if (fast === undefined) {
      return plain;
    }
    // Past the detail the points are shown as they are.
    const marked = panes.map((pane) => {
      const past = Fast.magnified(fast.step, pane.x.to - pane.x.from, pane.box.width * ratio);
      return past ? { ...pane, curves: pane.curves.map((curve) => ({ ...curve, marked: true })) } : pane;
    });
    return { ...plain, panes: marked, mark: FastWords.badge(fast) };
  }

  /** The vertical range of the unit `unit`: the person's, else around what shows. */
  private static along(plot: Ranges, unit: string, curves: readonly CurvePicture[], x: AxisScale): AxisScale {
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
