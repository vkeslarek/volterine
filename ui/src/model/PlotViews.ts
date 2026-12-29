/**
 * A view and the data it was taken over. A range belongs to the data it was chosen on: when that changes it is brought
 * back inside the new limits, a cut is worked out again or lifted, and a view with nothing in it has a way back.
 */

import { Traces } from "../plot/Trace";
import type { Range } from "../plot/AxisScale";
import type { PanePicture } from "../plot/Picture";
import type { PlotState } from "./Plot";
import type { Frame } from "./PlotLayout";
import { PlotLimits, type Extents } from "./PlotLimits";

/** Views over data. */
export class PlotViews {
  /**
   * What the ranges of a plot of the run `run` belong to: the scale to the run, each axis to the run and the columns
   * drawn on it.
   */
  public static spans(run: string, frames: readonly Frame[]): Record<string, string> {
    const columns = new Map<string, Set<number>>();
    for (const drawn of frames.flatMap((frame) => (frame.kind === "track" ? [] : frame.drawn))) {
      columns.set(drawn.unit, (columns.get(drawn.unit) ?? new Set()).add(drawn.column));
    }
    const units = [...columns].map(([unit, held]) => [unit, `${run} ${[...held].sort().join(",")}`] as const);
    return { x: run, ...Object.fromEntries(units) };
  }

  /** `plot` as it is drawn: each cut axis at the range offered now, or at what it showed before when none is. */
  public static effective(plot: PlotState, offers: Readonly<Record<string, Range>>): PlotState {
    const cuts = Object.entries(plot.cut);
    if (cuts.length === 0) {
      return plot;
    }
    let y = plot.y;
    for (const [unit, cut] of cuts) {
      y = PlotViews.placed(y, unit, offers[unit] ?? cut?.before);
    }
    return { ...plot, y };
  }

  /**
   * `plot` held against the data `spans` names: what belonged to other data is brought inside the limits of `data`, and
   * a cut takes the range `offers` now or is lifted. On a new run a range, a cursor or a marker that lies outside it
   * is let go, and `letGo` names it. The same plot when nothing changed.
   */
  public static settled(
    plot: PlotState,
    data: Extents,
    spans: Readonly<Record<string, string>>,
    offers: Readonly<Record<string, Range>>,
  ): PlotState {
    const changed = Object.entries(spans).filter(([key, span]) => plot.belongs[key] !== span);
    if (changed.length === 0) {
      return plot;
    }
    let next: PlotState = { ...plot, belongs: { ...plot.belongs, ...Object.fromEntries(changed) } };
    for (const [key] of changed) {
      if (plot.belongs[key] === undefined || PlotViews.isTyped(plot, key)) {
        continue;
      }
      next = key === "x" ? PlotViews.across(next, data) : PlotViews.upright(next, key, data, offers[key]);
    }
    const anew = plot.belongs["x"] !== undefined && changed.some(([key]) => key === "x");
    return anew ? PlotViews.within(plot, next, data.x) : next;
  }

  /** Whether the range of `key` is still the one the person typed: a zoom, a drag or a cut sets another. */
  private static isTyped(plot: PlotState, key: string): boolean {
    const typed = plot.typed[key];
    const shown = key === "x" ? plot.x : plot.y[key];
    return typed !== undefined && shown?.from === typed.from && shown.to === typed.to;
  }

  /** The panes of `panes` that show nothing of their curves while the plot has a way back to them. */
  public static emptied(plot: PlotState, panes: readonly PanePicture[]): number[] {
    const chosen = plot.x !== undefined || Object.keys(plot.y).length > 0 || Object.keys(plot.cut).length > 0;
    if (!chosen) {
      return [];
    }
    return panes.flatMap((pane, place) => {
      const seen = pane.curves.some((curve) => {
        const axis = curve.side === "right" ? (pane.right ?? pane.left) : pane.left;
        return Traces.seen(curve.trace, pane.x, axis.scale);
      });
      return pane.curves.length === 0 || seen ? [] : [place];
    });
  }

  /**
   * `next`, what `before` becomes on a new result that reaches over `reach`: without the cursors and markers beyond it,
   * and naming what was let go.
   */
  private static within(before: PlotState, next: PlotState, reach: Range | undefined): PlotState {
    const outside = (at: number) => reach !== undefined && (at < reach.from || at > reach.to);
    const gone = (["a", "b"] as const).filter((which) => next[which] !== undefined && outside(next[which].at));
    const markers = next.markers.filter((marker) => !outside(marker.at));
    const letGo = [
      ...(before.x !== undefined && next.x === undefined ? ["the view"] : []),
      ...gone.map((which) => `cursor ${which.toUpperCase()}`),
      ...next.markers.filter((marker) => outside(marker.at)).map((marker) => marker.name),
    ];
    const kept = { ...next, markers, letGo: letGo.length === 0 ? undefined : letGo };
    return gone.reduce((plot, which) => ({ ...plot, [which]: undefined }), kept);
  }

  /** `plot` with its scale inside the data. */
  private static across(plot: PlotState, data: Extents): PlotState {
    return { ...plot, x: PlotViews.brought(plot.x, data.x, data.logarithmic?.x ?? false) };
  }

  /** `range` brought inside `limits`; none when it shows nothing of them. */
  private static brought(range: Range | undefined, limits: Range | undefined, logarithmic: boolean): Range | undefined {
    const apart = range !== undefined && limits !== undefined && (range.to < limits.from || range.from > limits.to);
    return apart ? undefined : PlotLimits.inside(range, limits, logarithmic);
  }

  /** `held` with `value` under `key`, or without the key when there is none. */
  public static placed<Held>(
    held: Readonly<Partial<Record<string, Held>>>,
    key: string,
    value: Held | undefined,
  ): Partial<Record<string, Held>> {
    const others = Object.fromEntries(Object.entries(held).filter(([each]) => each !== key));
    return value === undefined ? others : { ...others, [key]: value };
  }

  /** `plot` with the axis of `unit` inside the data, or at what is offered when it is cut. */
  private static upright(plot: PlotState, unit: string, data: Extents, offer: Range | undefined): PlotState {
    const held = plot.cut[unit];
    if (held === undefined) {
      const logarithmic = data.logarithmic?.y.includes(unit) ?? false;
      const inside = PlotViews.brought(plot.y[unit], data.y[unit], logarithmic);
      return { ...plot, y: PlotViews.placed(plot.y, unit, inside) };
    }
    const cut = offer === undefined ? PlotViews.placed(plot.cut, unit, undefined) : plot.cut;
    return { ...plot, cut, y: PlotViews.placed(plot.y, unit, offer ?? held.before) };
  }
}
