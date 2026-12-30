/** What one plot shows and how: its curves, ranges, cursors and markers. Every change makes a new plot. */

import type { NumberForm } from "./Levels";
import type { Range } from "../plot/AxisScale";
import { Curves, type Curve, type CurveName } from "./Curve";
import type { Measure } from "./Measures";
import type { Subjects } from "./Subjects";

/** A cursor: a place of the scale, on a curve. */
export interface Cursor {
  readonly at: number;
  readonly curve: CurveName;
}

/** A place a person marked and named. */
export interface Marker extends Cursor {
  readonly name: string;
}

/** An axis whose peaks a person asked to leave out: what it showed before, to give back. */
export interface Cut {
  readonly before: Range | undefined;
}

/** The parts of a plot that change. */
export interface PlotState {
  readonly curves: readonly Curve[];
  /** The range of the scale; all of it when absent. */
  readonly x: Range | undefined;
  /**
   * The range of the scale from which the plot follows the run that goes. It follows while `x` is this very range, so
   * that any zoom or pan, which makes another, ends it.
   */
  readonly follow?: Range | undefined;
  /** The range of each vertical axis by its unit; fitted to what shows when absent. */
  readonly y: Readonly<Partial<Record<string, Range>>>;
  /** The axes whose peaks are left out, by unit: their ranges are worked out from the data there is. */
  readonly cut: Readonly<Partial<Record<string, Cut>>>;
  /** The data each range was last held against, by unit, and "x" for the scale: see {@link PlotViews.settled}. */
  readonly belongs: Readonly<Partial<Record<string, string>>>;
  /** What the newest result let go of, for lying outside it, until the person has read it. */
  readonly letGo?: readonly string[] | undefined;
  /** The ranges a person typed, by unit, and "x" for the scale: theirs while they are the ones shown. */
  readonly typed: Readonly<Partial<Record<string, Range>>>;
  /** Whether the scale is logarithmic, when the person said. */
  readonly logarithmicX: boolean | undefined;
  /** The vertical units drawn logarithmic. */
  readonly logarithmicY: readonly string[];
  readonly a: Cursor | undefined;
  readonly b: Cursor | undefined;
  readonly markers: readonly Marker[];
  /** The measurements of the plot. */
  readonly measures: readonly Measure[];
  /** Whether a phase is kept within one turn. */
  readonly wrapped: boolean;
  /** Whether the rows are shown as a table. */
  readonly table: boolean;
}

/** One plot. */
export class Plot {
  /** A plot of `curves` that shows all of them. */
  public static of(curves: readonly Curve[]): PlotState {
    return {
      curves,
      x: undefined,
      y: {},
      cut: {},
      belongs: {},
      typed: {},
      logarithmicX: undefined,
      logarithmicY: [],
      a: undefined,
      b: undefined,
      markers: [],
      measures: [],
      wrapped: false,
      table: false,
    };
  }

  /** `plot` with each curve of a probe that left the drawing on the probe that has its name, if one has: once each. */
  public static followed(plot: PlotState, subjects: Subjects): PlotState {
    const curves: Curve[] = [];
    for (const curve of plot.curves) {
      const next = { ...subjects.followed(curve), colour: curve.colour };
      if (!curves.some((each) => Curves.same(each, next))) {
        curves.push(next);
      }
    }
    const moved = <Kept extends Cursor>(cursor: Kept): Kept => ({ ...cursor, curve: subjects.followed(cursor.curve) });
    return {
      ...plot,
      curves,
      a: plot.a && moved(plot.a),
      b: plot.b && moved(plot.b),
      markers: plot.markers.map(moved),
    };
  }

  /** `plot` with each curve of a probe called as the probe is now. */
  public static named(plot: PlotState, subjects: Subjects): PlotState {
    const curves = plot.curves.map((curve) => {
      const called = curve.subject.kind === "probe" ? subjects.name(curve) : curve.called;
      return called === curve.called ? curve : { ...curve, called };
    });
    return curves.every((curve, place) => curve === plot.curves[place]) ? plot : { ...plot, curves };
  }

  /** `plot` with the curve `name`, where it has none. */
  public static added(plot: PlotState, name: CurveName): PlotState {
    if (plot.curves.some((curve) => Curves.same(curve, name))) {
      return plot;
    }
    const colour = Curves.freeColour(plot.curves);
    return { ...plot, curves: [...plot.curves, { ...name, colour }] };
  }

  /** `plot` with the curve `name` standing before the curve `before`. */
  public static ordered(plot: PlotState, name: CurveName, before: CurveName): PlotState {
    const moved = plot.curves.find((curve) => Curves.same(curve, name));
    if (moved === undefined || Curves.same(name, before)) {
      return plot;
    }
    const rest = plot.curves.filter((curve) => curve !== moved);
    const place = rest.findIndex((curve) => Curves.same(curve, before));
    return place < 0 ? plot : { ...plot, curves: rest.toSpliced(place, 0, moved) };
  }

  /** `plot` with the bus `name` written in `form`. */
  public static formed(plot: PlotState, name: CurveName, form: NumberForm): PlotState {
    const curves = plot.curves.map((curve) => (Curves.same(curve, name) ? { ...curve, form } : curve));
    return { ...plot, curves };
  }

  /** `plot` with the curves computed by `texts` after the curve `name`; those it already has stay where they are. */
  public static unfolded(plot: PlotState, name: CurveName, texts: readonly string[]): PlotState {
    let next = plot;
    let after: CurveName = name;
    for (const text of texts) {
      const bit = Curves.computed(text);
      if (next.curves.some((curve) => Curves.same(curve, bit))) {
        continue;
      }
      const place = next.curves.findIndex((curve) => Curves.same(curve, after)) + 1;
      const curve = { ...bit, colour: Curves.freeColour(next.curves) };
      next = { ...next, curves: next.curves.toSpliced(place, 0, curve) };
      after = bit;
    }
    return next;
  }

  /** `plot` without the curve `name`, and without the cursors and markers on it. */
  public static removed(plot: PlotState, name: CurveName): PlotState {
    const keeps = (cursor: Cursor | undefined) => cursor !== undefined && !Curves.same(cursor.curve, name);
    return {
      ...plot,
      curves: plot.curves.filter((curve) => !Curves.same(curve, name)),
      a: keeps(plot.a) ? plot.a : undefined,
      b: keeps(plot.b) ? plot.b : undefined,
      markers: plot.markers.filter((marker) => !Curves.same(marker.curve, name)),
    };
  }

  /** `plot` with the curve `name` when it lacks it, else without it. */
  public static toggled(plot: PlotState, name: CurveName): PlotState {
    const present = plot.curves.some((curve) => Curves.same(curve, name));
    return present ? Plot.removed(plot, name) : Plot.added(plot, name);
  }

  /**
   * `plot` with the curve of the quantity `name` reads, or without every curve that reads it: what a press on the
   * drawing does.
   */
  public static switched(plot: PlotState, name: CurveName, subjects: Subjects): PlotState {
    const quantity = subjects.quantity(name);
    const reading = plot.curves.filter(
      (curve) => Curves.same(curve, name) || (quantity !== undefined && subjects.quantity(curve) === quantity),
    );
    return reading.length === 0
      ? Plot.added(plot, name)
      : reading.reduce((left, curve) => Plot.removed(left, curve), plot);
  }

  /**
   * `plot` with a curve of the quantity of a probe just placed, that is no probe's, given the probe's name: its place,
   * colour and cursors stay, for the person has now named it. The same plot when there is none.
   */
  public static renamedBy(plot: PlotState, name: CurveName, subjects: Subjects): PlotState {
    const quantity = subjects.quantity(name);
    const replaced = plot.curves.find(
      (curve) => curve.subject.kind !== "probe" && quantity !== undefined && subjects.quantity(curve) === quantity,
    );
    if (replaced === undefined) {
      return plot;
    }
    const retargeted = <Held extends Cursor>(cursor: Held): Held =>
      Curves.same(cursor.curve, replaced) ? { ...cursor, curve: name } : cursor;
    return {
      ...plot,
      curves: plot.curves.map((curve) => (curve === replaced ? { ...name, colour: curve.colour } : curve)),
      a: plot.a === undefined ? undefined : retargeted(plot.a),
      b: plot.b === undefined ? undefined : retargeted(plot.b),
      markers: plot.markers.map((marker) => retargeted(marker)),
    };
  }

  /**
   * `plot` with the curve of a probe just placed. A curve of the same quantity that is no probe's gives it its place,
   * colour and cursors: the person has now named it.
   */
  public static probed(plot: PlotState, name: CurveName, subjects: Subjects): PlotState {
    const renamed = Plot.renamedBy(plot, name, subjects);
    return renamed === plot ? Plot.added(plot, name) : renamed;
  }

  /** `plot` with the curve `next` where `old` stood, its colour and what stands on it kept. */
  public static rewritten(plot: PlotState, old: CurveName, next: CurveName): PlotState {
    const moved = <Held extends Cursor>(cursor: Held): Held =>
      Curves.same(cursor.curve, old) ? { ...cursor, curve: next } : cursor;
    return {
      ...plot,
      curves: plot.curves.map((curve) => (Curves.same(curve, old) ? { ...next, colour: curve.colour } : curve)),
      a: plot.a && moved(plot.a),
      b: plot.b && moved(plot.b),
      markers: plot.markers.map(moved),
    };
  }

  /** `plot` showing everything again. */
  public static fitted(plot: PlotState): PlotState {
    return { ...plot, x: undefined, y: {}, cut: {}, typed: {} };
  }

  /** `plot` with its heights fitted to what shows of the scale now. */
  public static heightFitted(plot: PlotState): PlotState {
    return { ...plot, y: {}, cut: {} };
  }

  /** `plot` with a new marker on `cursor`, named after the markers there are. */
  public static marked(plot: PlotState, cursor: Cursor): PlotState {
    let number = plot.markers.length + 1;
    while (plot.markers.some((marker) => marker.name === `M${String(number)}`)) {
      number += 1;
    }
    return { ...plot, markers: [...plot.markers, { ...cursor, name: `M${String(number)}` }] };
  }

  /** `plot` with the marker `name` called `next`. */
  public static renamed(plot: PlotState, name: string, next: string): PlotState {
    const markers = plot.markers.map((marker) => (marker.name === name ? { ...marker, name: next } : marker));
    return { ...plot, markers };
  }

  /** `plot` without the marker `name`. */
  public static unmarked(plot: PlotState, name: string): PlotState {
    return { ...plot, markers: plot.markers.filter((marker) => marker.name !== name) };
  }
}
