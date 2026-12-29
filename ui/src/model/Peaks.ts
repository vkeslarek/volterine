/**
 * Short peaks that stretch an axis until the rest of its curves is flat: what each column's spread says of them, the
 * ranges with and without them, the words that tell of them and the marks of those a range cuts.
 */

import { AxisScale, type Range } from "../plot/AxisScale";
import type { PanePicture } from "../plot/Picture";
import { Traces, type Columns, type Trace } from "../plot/Trace";
import type { PlotState } from "./Plot";
import { PlotLayout, type Frame } from "./PlotLayout";
import { PlotLimits, type Extents } from "./PlotLimits";
import { PlotViews } from "./PlotViews";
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
  /** How many peaks the mark stands for; 0 where columns of pixels cannot tell. */
  readonly count: number;
}

/** A value beyond an axis, at a pixel of its pane. */
interface Beyond {
  readonly pixel: number;
  readonly value: number;
  readonly at: number;
  /** Whether the point before it was beyond too: the curve has not come back. */
  readonly joined: boolean;
  /** Which stretch of points beyond the edge it is in, without a point inside between them. */
  readonly stretch: number;
  /** Where on the scale it begins and ends: a peak of columns may take several. */
  readonly first: number;
  readonly last: number;
}

/** The peaks that one mark stands for. */
interface Group {
  /** Where the mark stands: at the first of them. */
  readonly pixel: number;
  readonly farthest: Beyond;
  readonly count: number;
  readonly first: number;
  readonly last: number;
  /** Whether the curve was surely inside between some of them. */
  readonly apart: boolean;
}

/** How many times taller than the rest alone an axis is when its peaks hide the rest. */
const HIDING = 2;
/** Pixels a mark takes: peaks nearer than this to it are counted by it. */
const ROOM = 10;
/** A body this much of the whole, or narrower than a constant is read, is a constant around its middle. */
const ROUNDED = 0.58;
/** The least half height of an axis about a constant: a share of its size, and of the peaks. */
const ABOUT = 0.1;
const AGAINST = 0.001;
/** The most of the whole height that a least half height may take: the margin of the axis with everything. */
const MARGIN = 0.08;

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
    for (const frame of frames.filter((each) => each.kind !== "track")) {
      for (const drawn of frame.drawn) {
        const spread = spreads.get(drawn.column);
        if (spread === undefined) {
          continue;
        }
        const shown = (value: number) => PlotLayout.shown(drawn.shownAs, value);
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

  /**
   * `units` with what the curves of `frames` hold in `traces`, the whole run as fetched: the limits of a run that grows,
   * whose spreads are not measured yet. A unit whose curves hold no number stands at zero.
   */
  public static widened(
    units: Readonly<Record<string, UnitSpread>>,
    frames: readonly Frame[],
    traces: ReadonlyMap<number, Trace>,
  ): Record<string, UnitSpread> {
    const reaches = new Map<string, Range>();
    for (const frame of frames.filter((each) => each.kind !== "track")) {
      for (const drawn of frame.drawn) {
        const trace = traces.get(drawn.column);
        const [low, high] =
          trace === undefined
            ? [Infinity, -Infinity]
            : Traces.extent(Traces.mapped(trace, (value) => PlotLayout.shown(drawn.shownAs, value)));
        const held = reaches.get(drawn.unit) ?? { from: Infinity, to: -Infinity };
        reaches.set(drawn.unit, { from: Math.min(held.from, low), to: Math.max(held.to, high) });
      }
    }
    const widened = { ...units };
    for (const [unit, { from, to }] of reaches) {
      const full = from <= to ? { from, to } : undefined;
      const held = widened[unit];
      const none = { from: 0, to: 0 };
      if (held === undefined) {
        widened[unit] = { full: full ?? none, body: full ?? none };
      } else if (full !== undefined) {
        widened[unit] = { full: Peaks.both(held.full, full), body: held.body };
      }
    }
    return widened;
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
      x: Peaks.scaleLimits(reach, logarithmicX),
      y: Object.fromEntries(spreads.map(around)),
      body: Object.fromEntries(spreads.map(middle)),
      logarithmic: { x: logarithmicX, y: logarithmicY },
    };
  }

  /**
   * The range of each axis without its peaks, by unit, where that shows the rest at least twice as tall: values of the
   * curves with a little room, never narrower than a person reads around a constant.
   */
  public static offers(
    units: Readonly<Record<string, UnitSpread>>,
    logarithmicY: readonly string[],
  ): Record<string, Range> {
    const offers: Record<string, Range> = {};
    for (const [unit, spread] of Object.entries(units)) {
      const { full } = spread;
      const logarithmic = logarithmicY.includes(unit) && full.from > 0;
      const rest = Peaks.rest(spread, logarithmic);
      const all = AxisScale.around(full.from, full.to, logarithmic);
      if (full.to > full.from && Peaks.height(all) > HIDING * Peaks.height(rest)) {
        offers[unit] = { from: rest.from, to: rest.to };
      }
    }
    return offers;
  }

  /**
   * The axes of `panes` whose peaks hide the rest, or have been cut from it. None is told that would leave its curves
   * out of the view.
   */
  public static hiding(
    plot: Pick<PlotState, "cut" | "logarithmicY">,
    panes: readonly PanePicture[],
    units: Readonly<Record<string, UnitSpread>>,
  ): Hiding[] {
    const offers = Peaks.offers(units, plot.logarithmicY);
    return panes
      .filter((pane) => pane.track === undefined)
      .flatMap((pane) => {
        const sides = [
          { axis: pane.left, side: "left" as const },
          ...(pane.right === undefined ? [] : [{ axis: pane.right, side: "right" as const }]),
        ];
        return sides.flatMap(({ axis: { title, scale }, side }): Hiding[] => {
          const spread = units[title];
          const offer = offers[title];
          if (spread === undefined || offer === undefined) {
            return [];
          }
          const rest = new AxisScale(offer, scale.logarithmic);
          const cut = plot.cut[title] !== undefined;
          if (!cut) {
            const curves = pane.curves.filter((curve) => curve.side === side);
            const left = curves.length > 0 && !curves.some((curve) => Traces.seen(curve.trace, pane.x, offer));
            if (left || !(Peaks.height(scale) > HIDING * Peaks.height(rest))) {
              return [];
            }
          }
          const state = cut ? "cut" : "hiding";
          return [{ unit: title, state, rest: offer, peaks: Peaks.words(spread, offer, title) }];
        });
      });
  }

  /** `plot` with each axis of `hiding` at the range of the rest; with `cut`, back to what it showed before. */
  public static toggled(plot: PlotState, hiding: readonly Hiding[], cut: boolean): PlotState {
    let { y, cut: held } = plot;
    for (const { unit, rest } of hiding) {
      if (cut) {
        y = PlotViews.placed(y, unit, held[unit]?.before);
        held = PlotViews.placed(held, unit, undefined);
      } else {
        held = PlotViews.placed(held, unit, { before: y[unit] });
        y = PlotViews.placed(y, unit, rest);
      }
    }
    return { ...plot, y, cut: held };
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

  /** Where the number of a mark that stands for several peaks is written: inside the frame, by its arrow. */
  public static counted({ x, y, up }: EdgeMark): { x: number; y: number } {
    return { x, y: up ? y + 16 : y - 10 };
  }

  /** The marks at the edges of `pane` where its curves go beyond their axes. */
  public static marks(pane: PanePicture, scale: { readonly name: string; readonly unit: string }): EdgeMark[] {
    return pane.curves.flatMap((curve) => {
      const axis = curve.side === "right" ? (pane.right ?? pane.left) : pane.left;
      const { from, to } = axis.scale;
      const slack = (to - from) * 1e-9;
      return [true, false].flatMap((up) => {
        const beyond = (value: number) => (up ? value > to + slack : value < from - slack);
        const peaks = Peaks.peaks(Peaks.beyond(curve.trace, pane, up, beyond), up);
        return Peaks.grouped(peaks, up).map((group) => ({
          x: pane.box.left + group.pixel,
          y: up ? pane.box.top : pane.box.top + pane.box.height,
          up,
          colour: curve.colour,
          words: Peaks.told(group, up, curve.trace, axis.title, scale.unit),
          count: curve.trace.kind === "samples" ? group.count : 0,
        }));
      });
    });
  }

  /**
   * What a mark says of its peaks. Rows tell how many there are. Columns of pixels do not: they tell two apart only
   * where a column between them is inside, and else only how far the curve went from where to where.
   */
  private static told(group: Group, up: boolean, trace: Trace, unit: string, scale: string): string {
    const { farthest, count, apart } = group;
    const value = Quantity.written(farthest.value, unit);
    const at = Peaks.when(farthest.at, trace, scale);
    const way = up ? "up" : "down";
    if (count === 1) {
      return `${value} at ${at}`;
    }
    if (trace.kind === "samples") {
      return `${String(count)} peaks, ${way} to ${value} at ${at}`;
    }
    const [first, last] = [Peaks.when(group.first, trace, scale), Peaks.when(group.last, trace, scale)];
    const where = first === last ? `at ${first}` : `from ${first} to ${last}`;
    return `${apart ? "many peaks, " : ""}${way} to ${value}, ${where}`;
  }

  /** A place of the scale in words, no finer than `trace` knows it: a column of pixels is as fine as it is wide. */
  private static when(at: number, trace: Trace, unit: string): string {
    if (trace.kind === "samples") {
      return Quantity.written(at, unit);
    }
    const width = Peaks.columnWidth(trace, at);
    const step = 10 ** Math.floor(Math.log10(width));
    return `about ${Quantity.written(Math.round(at / step) * step, unit)}`;
  }

  /** How wide on the scale the column of `trace` at `at` is. */
  private static columnWidth({ span, least }: Columns, at: number): number {
    const { from, to, logarithmic } = span;
    return logarithmic ? at * ((to / from) ** (1 / least.length) - 1) : (to - from) / least.length;
  }

  /** The values of `trace` in the view of `pane` that go over its top, or under its bottom, along its pixels. */
  private static beyond(trace: Trace, pane: PanePicture, up: boolean, beyond: (value: number) => boolean): Beyond[] {
    const found: Beyond[] = [];
    // Whether the point before was beyond, and whether the curve stayed out the whole of it.
    let [out, stayed] = [false, false];
    let stretch = 0;
    const take = (at: number, value: number, throughout: boolean, apart: boolean): void => {
      const share = pane.x.share(at);
      const goes = Number.isFinite(value) && beyond(value);
      // A point where a line leaves the view is at its end, to rounding.
      if (goes && share >= -1e-9 && share <= 1 + 1e-9) {
        const joined = out && !apart;
        stretch += out ? 0 : 1;
        found.push({ pixel: share * pane.box.width, value, at, joined, stretch, first: at, last: at });
      }
      [out, stayed] = [goes, throughout];
    };
    if (trace.kind === "samples") {
      for (const run of Traces.runs(trace, pane.x)) {
        out = false;
        for (const { at, value } of run) {
          take(at, value, true, false);
        }
      }
    } else {
      const { from, to, logarithmic } = trace.span;
      const span = new AxisScale({ from, to }, logarithmic);
      trace.greatest.forEach((greatest, place) => {
        const least = trace.least[place] ?? Number.NaN;
        const at = span.value((place + 0.5) / trace.least.length);
        // The side of the column that goes to this edge, and whether its other side is beyond it too.
        const [far, near] = up ? [greatest, least] : [least, greatest];
        const throughout = beyond(near);
        // A column that came back inside, after one that did too, may be another peak.
        take(at, far, throughout, !stayed && !throughout);
      });
    }
    return found;
  }

  /** The farthest value of each stretch beyond the edge. */
  private static peaks(found: readonly Beyond[], up: boolean): Beyond[] {
    const peaks: Beyond[] = [];
    for (const each of found) {
      const held = peaks.at(-1);
      if (held === undefined || !each.joined) {
        peaks.push(each);
      } else {
        const farthest = Peaks.farther(each, held, up) ? each : held;
        peaks[peaks.length - 1] = { ...farthest, joined: held.joined, first: held.first, last: each.last };
      }
    }
    return peaks.sort((one, other) => one.pixel - other.pixel);
  }

  /** The peaks in groups that each have room for one mark: the next begins where the mark of the one before ends. */
  private static grouped(peaks: readonly Beyond[], up: boolean): Group[] {
    const groups: Group[] = [];
    for (const each of peaks) {
      const held = groups.at(-1);
      const { pixel, first, last } = each;
      if (held === undefined || pixel - held.pixel >= ROOM) {
        groups.push({ pixel, farthest: each, count: 1, first, last, apart: false });
      } else {
        groups[groups.length - 1] = {
          pixel: held.pixel,
          farthest: Peaks.farther(each, held.farthest, up) ? each : held.farthest,
          count: held.count + 1,
          first: Math.min(held.first, first),
          last: Math.max(held.last, last),
          apart: held.apart || each.stretch !== held.farthest.stretch,
        };
      }
    }
    return groups;
  }

  /** Whether `one` goes farther over the top, or under the bottom, than `other`. */
  private static farther(one: Beyond, other: Beyond, up: boolean): boolean {
    return up ? one.value > other.value : one.value < other.value;
  }

  /** How far the peaks go beyond the range of the rest, with their unit: each side that is cut. */
  private static words({ full }: UnitSpread, rest: Range, unit: string): string {
    const above = full.to > rest.to;
    const below = full.from < rest.from;
    const top = Quantity.written(full.to, unit);
    const bottom = Quantity.written(full.from, unit);
    if (above && below) {
      return `from ${bottom} to ${top}`;
    }
    return below ? `down to ${bottom}` : `up to ${top}`;
  }

  /** The axis of the rest of a unit: its values with room, or what a person reads around a constant. */
  private static rest({ full, body }: UnitSpread, logarithmic: boolean): AxisScale {
    if (logarithmic && body.from > 0) {
      return AxisScale.around(body.from, body.to, true);
    }
    const span = full.to - full.from;
    const middle = (body.from + body.to) / 2;
    const least = Math.min(Math.max(Math.abs(middle) * ABOUT, span * AGAINST), span * MARGIN);
    if ((body.to - body.from) * ROUNDED >= least) {
      return AxisScale.around(body.from, body.to);
    }
    return new AxisScale({ from: middle - least, to: middle + least });
  }

  /** How tall an axis is, in its own places. */
  private static height({ from, to, logarithmic }: AxisScale): number {
    return logarithmic ? Math.log(to / from) : to - from;
  }

  /** The limits of the scale: the data with a little room, and for one row a range about it. */
  private static scaleLimits(reach: readonly [number, number] | undefined, logarithmic: boolean): Range | undefined {
    if (reach === undefined) {
      return undefined;
    }
    const [from, to] = reach;
    if (to > from) {
      return PlotLimits.beside(from, to, logarithmic);
    }
    const about = AxisScale.around(from, to);
    return { from: about.from, to: about.to };
  }

  /** The range that holds both. */
  private static both(one: Range, other: Range): Range {
    return { from: Math.min(one.from, other.from), to: Math.max(one.to, other.to) };
  }

  /** The spread of an axis with one more curve. */
  private static joined(held: UnitSpread | undefined, more: UnitSpread): UnitSpread {
    if (held === undefined) {
      return more;
    }
    return { full: Peaks.both(held.full, more.full), body: Peaks.both(held.body, more.body) };
  }
}
