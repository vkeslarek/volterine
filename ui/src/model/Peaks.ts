/**
 * Short peaks that stretch an axis until the rest of its curves is flat: what each column's spread says of them, the
 * ranges with and without them, the words that tell of them and the marks of those a range cuts.
 */

import { AxisScale, type Range } from "../plot/AxisScale";
import type { PanePicture } from "../plot/Picture";
import type { Trace } from "../plot/Trace";
import type { PlotState } from "./Plot";
import { PlotLayout, type Frame } from "./PlotLayout";
import { PlotLimits, type Extents } from "./PlotLimits";
import { Quantity } from "./Quantity";

/** Where one column is: all of it, and all but the small share of the scale at each end. */
export interface Spread {
  readonly least: number;
  readonly greatest: number;
  readonly lower: number;
  readonly upper: number;
}

/** The axis of one unit: all its curves, and the same without their peaks. */
export interface UnitSpread {
  readonly full: Range;
  readonly body: Range;
}

/** An axis whose peaks hide the rest, or are cut from it. */
export interface Hiding {
  readonly unit: string;
  /** `hiding` while the peaks are on the axis, `cut` while it shows the rest alone. */
  readonly state: "hiding" | "cut";
  /** The range of the rest, with its room. */
  readonly rest: Range;
  /** How far the peaks go, in words. */
  readonly peaks: string;
}

/** A mark at the edge of a pane, of curves that go beyond it there. */
export interface EdgeMark {
  readonly x: number;
  readonly y: number;
  /** Whether the curve goes over the top, else under the bottom. */
  readonly up: boolean;
  readonly colour: string;
  /** The farthest value, and where on the scale. */
  readonly words: string;
}

/** A value beyond an axis, at a pixel of its pane. */
interface Beyond {
  readonly pixel: number;
  readonly value: number;
  readonly at: number;
  /** Whether the row before it was beyond too: the curve has not come back. */
  readonly joined: boolean;
}

/** How many times taller than the rest alone an axis is when its peaks hide the rest. */
const HIDING = 2;
/** Pixels within which the values beyond an edge are one mark. */
const NEAR = 6;

/** Reading and judging peaks. */
export class Peaks {
  /** The spreads of `columns` from the core's answer: four numbers each. */
  public static read(numbers: Float64Array, columns: readonly number[]): Map<number, Spread> {
    return new Map(
      columns.map((column, place) => {
        const at = (which: number) => numbers[place * 4 + which] ?? Number.NaN;
        return [column, { least: at(0), greatest: at(1), lower: at(2), upper: at(3) }];
      }),
    );
  }

  /** The spread of each unit's axis, as the panes show the values. */
  public static units(frames: readonly Frame[], spreads: ReadonlyMap<number, Spread>): Record<string, UnitSpread> {
    const units: Record<string, UnitSpread> = {};
    for (const frame of frames) {
      for (const drawn of frame.drawn) {
        const spread = spreads.get(drawn.column);
        if (spread === undefined) {
          continue;
        }
        const shown = (value: number) => PlotLayout.shown(frame.kind, value);
        const [least, greatest] = [shown(spread.least), shown(spread.greatest)];
        const [lower, upper] = [shown(spread.lower), shown(spread.upper)];
        // Zero in decibels has no place: the axis starts where the rest does.
        const low = Number.isFinite(least) ? least : lower;
        if (!Number.isFinite(low) || !Number.isFinite(greatest) || !Number.isFinite(upper)) {
          continue;
        }
        const body = { from: Number.isFinite(lower) ? lower : low, to: upper };
        units[drawn.unit] = Peaks.joined(units[drawn.unit], { full: { from: low, to: greatest }, body });
      }
    }
    return units;
  }

  /** Where the data of a plot is: the scale's `reach`, and each axis with all its curves. */
  public static extents(
    reach: readonly [number, number] | undefined,
    logarithmicX: boolean,
    units: Readonly<Record<string, UnitSpread>>,
    logarithmicY: readonly string[],
  ): Extents {
    const spreads = Object.entries(units);
    const around = ([unit, { full }]: [string, UnitSpread]) => {
      const { from, to } = AxisScale.around(full.from, full.to, logarithmicY.includes(unit));
      return [unit, { from, to }] as const;
    };
    const middle = ([unit, { body }]: [string, UnitSpread]) => [unit, (body.from + body.to) / 2] as const;
    return {
      x: reach === undefined || !(reach[1] > reach[0]) ? undefined : PlotLimits.beside(...reach, logarithmicX),
      y: Object.fromEntries(spreads.map(around)),
      body: Object.fromEntries(spreads.map(middle)),
    };
  }

  /** The axes of `panes` whose peaks hide the rest, or have been cut from it. */
  public static hiding(
    plot: Pick<PlotState, "y">,
    panes: readonly PanePicture[],
    units: Readonly<Record<string, UnitSpread>>,
  ): Hiding[] {
    const axes = panes.flatMap((pane) => (pane.right === undefined ? [pane.left] : [pane.left, pane.right]));
    return axes.flatMap(({ title, scale }): Hiding[] => {
      const spread = units[title];
      if (spread === undefined) {
        return [];
      }
      const { full, body } = spread;
      const rest = AxisScale.around(body.from, body.to, scale.logarithmic);
      const all = AxisScale.around(full.from, full.to, scale.logarithmic);
      const height = ({ from, to, logarithmic }: AxisScale) => (logarithmic ? Math.log(to / from) : to - from);
      if (!(height(all) > HIDING * height(rest))) {
        return [];
      }
      const given = plot.y[title];
      const cut = given !== undefined && given.from === rest.from && given.to === rest.to;
      if (!cut && !(height(scale) > HIDING * height(rest))) {
        return [];
      }
      const state = cut ? "cut" : "hiding";
      return [{ unit: title, state, rest: { from: rest.from, to: rest.to }, peaks: Peaks.words(spread, rest, title) }];
    });
  }

  /** `plot` with each axis of `hiding` at the range of the rest; with `cut`, back to showing all. */
  public static toggled(plot: PlotState, hiding: readonly Hiding[], cut: boolean): PlotState {
    const units = new Set(hiding.map((each) => each.unit));
    const others = Object.fromEntries(Object.entries(plot.y).filter(([unit]) => !units.has(unit)));
    const rests = cut ? {} : Object.fromEntries(hiding.map((each) => [each.unit, each.rest]));
    return { ...plot, y: { ...others, ...rests } };
  }

  /** What the line says of `hiding`: its words, the axes its button acts on, and whether they are cut now. */
  public static said(hiding: readonly Hiding[]) {
    const present = hiding.filter((each) => each.state === "hiding");
    const cut = present.length === 0;
    const which = cut ? hiding : present;
    if (which.length === 0) {
      return undefined;
    }
    const peaks = which.map((each) => each.peaks).join(" and ");
    return { words: `Peaks ${peaks} ${cut ? "are cut" : "hide the rest"}.`, which, cut };
  }

  /** The path of the arrow of a mark. */
  public static arrow({ x, y, up }: EdgeMark): string {
    const tail = up ? 7 : -7;
    return `M${String(x)} ${String(y)}l-4.5 ${String(tail)}h9z`;
  }

  /** The marks at the edges of `pane` where its curves go beyond their axes. */
  public static marks(pane: PanePicture, scale: { readonly name: string; readonly unit: string }): EdgeMark[] {
    return pane.curves.flatMap((curve) => {
      const axis = curve.side === "right" ? (pane.right ?? pane.left) : pane.left;
      const { from, to } = axis.scale;
      const slack = (to - from) * 1e-9;
      return [true, false].flatMap((up) => {
        const beyond = (value: number) => (up ? value > to + slack : value < from - slack);
        return Peaks.runs(Peaks.beyond(curve.trace, pane, up, beyond), up).map(({ pixel, value, at }) => ({
          x: pane.box.left + pixel,
          y: up ? pane.box.top : pane.box.top + pane.box.height,
          up,
          colour: curve.colour,
          words: `${Quantity.written(value, axis.title)} at ${Quantity.written(at, scale.unit)}`,
        }));
      });
    });
  }

  /** The values of `trace` in the view of `pane` that `beyond` picks, along its pixels. */
  private static beyond(trace: Trace, pane: PanePicture, up: boolean, beyond: (value: number) => boolean): Beyond[] {
    const found: Beyond[] = [];
    let joined = false;
    const take = (at: number, value: number): void => {
      const share = pane.x.share(at);
      const out = beyond(value);
      if (out && share >= 0 && share <= 1) {
        found.push({ pixel: share * pane.box.width, value, at, joined });
      }
      joined = out;
    };
    if (trace.kind === "samples") {
      trace.y.forEach((value, place) => {
        take(trace.x[place] ?? Number.NaN, value);
      });
    } else {
      const { from, to, logarithmic } = trace.span;
      const span = new AxisScale({ from, to }, logarithmic);
      const values = up ? trace.greatest : trace.least;
      values.forEach((value, place) => {
        take(span.value((place + 0.5) / values.length), value);
      });
    }
    return found;
  }

  /** One value for each stretch beyond the edge, and for stretches nearer than a mark is wide: the farthest. */
  private static runs(found: readonly Beyond[], up: boolean): Beyond[] {
    const runs: Beyond[] = [];
    let last = -Infinity;
    for (const each of found) {
      const held = runs.at(-1);
      if (held === undefined || (!each.joined && Math.abs(each.pixel - last) > NEAR)) {
        runs.push(each);
      } else if (up ? each.value > held.value : each.value < held.value) {
        runs[runs.length - 1] = each;
      }
      last = each.pixel;
    }
    return runs;
  }

  /** How far the peaks go beyond the rest, with their unit. */
  private static words({ full, body }: UnitSpread, rest: AxisScale, unit: string): string {
    const room = (rest.to - rest.from) / 2;
    const above = full.to - body.to > room;
    const below = body.from - full.from > room;
    const top = Quantity.written(full.to, unit);
    const bottom = Quantity.written(full.from, unit);
    if (above && below) {
      return `from ${bottom} to ${top}`;
    }
    return below ? `down to ${bottom}` : `up to ${top}`;
  }

  /** The spread of an axis with one more curve. */
  private static joined(held: UnitSpread | undefined, more: UnitSpread): UnitSpread {
    if (held === undefined) {
      return more;
    }
    const join = (one: Range, other: Range) => ({
      from: Math.min(one.from, other.from),
      to: Math.max(one.to, other.to),
    });
    return { full: join(held.full, more.full), body: join(held.body, more.body) };
  }
}
