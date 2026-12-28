/** What the pointer does on a plot: zoom at the wheel, box, pan, and drag of an axis or a cursor. */

import { AxisScale } from "../plot/AxisScale";
import type { PanePicture } from "../plot/Picture";
import type { Point } from "./Geometry";
import type { PlotState } from "./Plot";

/** Where on a pane the pointer is: in its frame, or on the numbers of an axis. */
export type Zone = "frame" | "x" | "left" | "right";

/** A place on a plot. */
export interface Spot {
  readonly pane: number;
  readonly zone: Zone;
}

/** A drag under way. */
export type PlotGesture =
  | { readonly kind: "box"; readonly pane: number; readonly from: Point; readonly to: Point }
  | {
      readonly kind: "pan";
      readonly pane: number;
      readonly zone: Zone;
      readonly from: Point;
      readonly view: PanePicture;
    }
  | { readonly kind: "cursor"; readonly which: "a" | "b"; readonly pane: number };

/** A button going down on a plot. */
export interface PlotPress {
  readonly at: Point;
  readonly button: number;
  readonly control: boolean;
}

/** How near a cursor line a press takes it. */
const REACH = 6;
/** How far below or beside its frame an axis reaches. */
const AXIS = 54;
/** A box smaller than this is a click. */
const SMALL = 5;

/** The pointer on a plot. Points are pixels of the plot. */
export class PlotGestures {
  /** What is at `at`. */
  public static spot(panes: readonly PanePicture[], at: Point): Spot | undefined {
    const [x, y] = at;
    for (const [pane, { box, right }] of panes.entries()) {
      const inside = x >= box.left && x <= box.left + box.width;
      const level = y >= box.top && y <= box.top + box.height;
      if (inside && level) {
        return { pane, zone: "frame" };
      }
      if (level && x < box.left && x >= box.left - AXIS) {
        return { pane, zone: "left" };
      }
      if (level && right !== undefined && x > box.left + box.width && x <= box.left + box.width + AXIS) {
        return { pane, zone: "right" };
      }
    }
    const last = panes.at(-1);
    const below = last === undefined ? 0 : y - last.box.top - last.box.height;
    if (last !== undefined && below > 0 && below <= 24 && x >= last.box.left && x <= last.box.left + last.box.width) {
      return { pane: panes.length - 1, zone: "x" };
    }
    return undefined;
  }

  /** The gesture a press starts. */
  public static press(plot: PlotState, panes: readonly PanePicture[], press: PlotPress): PlotGesture | undefined {
    const spot = PlotGestures.spot(panes, press.at);
    const view = spot === undefined ? undefined : panes[spot.pane];
    if (spot === undefined || view === undefined) {
      return undefined;
    }
    const pans = press.button === 1 || (press.button === 0 && press.control);
    if (pans || (press.button === 0 && spot.zone !== "frame")) {
      return { kind: "pan", pane: spot.pane, zone: spot.zone, from: press.at, view };
    }
    if (press.button !== 0) {
      return undefined;
    }
    const near = (["a", "b"] as const).find((which) => {
      const cursor = plot[which];
      const across = cursor === undefined ? Infinity : view.box.left + view.x.share(cursor.at) * view.box.width;
      return Math.abs(across - press.at[0]) <= REACH;
    });
    if (near !== undefined) {
      return { kind: "cursor", which: near, pane: spot.pane };
    }
    return { kind: "box", pane: spot.pane, from: press.at, to: press.at };
  }

  /** The plot as a pan to `at` leaves it. */
  public static panned(plot: PlotState, gesture: Extract<PlotGesture, { kind: "pan" }>, at: Point): PlotState {
    const { view, zone, from } = gesture;
    const across = (from[0] - at[0]) / view.box.width;
    const down = (at[1] - from[1]) / view.box.height;
    let next = plot;
    if (zone === "frame" || zone === "x") {
      next = { ...next, x: PlotGestures.range(view.x.panned(across)) };
    }
    for (const side of ["left", "right"] as const) {
      const axis = view[side];
      if (axis !== undefined && (zone === side || (zone === "frame" && Math.abs(at[1] - from[1]) > SMALL))) {
        next = PlotGestures.ranged(next, axis.title, axis.scale.panned(down));
      }
    }
    return next;
  }

  /** The plot as the wheel turned by `factor` at `at` leaves it; with `vertical`, its vertical axes alone. */
  public static wheeled(
    plot: PlotState,
    panes: readonly PanePicture[],
    at: Point,
    factor: number,
    vertical: boolean,
  ): PlotState {
    const spot = PlotGestures.spot(panes, at);
    const view = spot === undefined ? undefined : panes[spot.pane];
    if (spot === undefined || view === undefined) {
      return plot;
    }
    const across = (at[0] - view.box.left) / view.box.width;
    const up = 1 - (at[1] - view.box.top) / view.box.height;
    const onlyY = vertical || spot.zone === "left" || spot.zone === "right";
    if (!onlyY) {
      return { ...plot, x: PlotGestures.range(view.x.zoomedAt(across, factor)) };
    }
    let next = plot;
    for (const side of ["left", "right"] as const) {
      const axis = view[side];
      if (axis !== undefined && (spot.zone === "frame" || spot.zone === "x" || spot.zone === side)) {
        next = PlotGestures.ranged(next, axis.title, axis.scale.zoomedAt(up, factor));
      }
    }
    return next;
  }

  /**
   * The plot zoomed to the box from `from` to `to`; a box that is flat one way zooms the other alone, and a click
   * leaves the plot.
   */
  public static boxed(plot: PlotState, view: PanePicture, from: Point, to: Point): PlotState {
    const { box } = view;
    const across = (x: number) => Math.min(1, Math.max(0, (x - box.left) / box.width));
    const up = (y: number) => Math.min(1, Math.max(0, 1 - (y - box.top) / box.height));
    const wide = Math.abs(to[0] - from[0]) > SMALL;
    const tall = Math.abs(to[1] - from[1]) > SMALL;
    let next = wide ? { ...plot, x: PlotGestures.range(view.x.between(across(from[0]), across(to[0]))) } : plot;
    for (const axis of [view.left, view.right]) {
      if (axis !== undefined && tall) {
        next = PlotGestures.ranged(next, axis.title, axis.scale.between(up(from[1]), up(to[1])));
      }
    }
    return next;
  }

  /** `plot` with the range of the unit `unit` set by hand. */
  public static ranged(plot: PlotState, unit: string, scale: AxisScale): PlotState {
    return { ...plot, y: { ...plot.y, [unit]: PlotGestures.range(scale) } };
  }

  /** The range alone of an axis, which is what a plot keeps. */
  private static range({ from, to }: AxisScale): { from: number; to: number } {
    return { from, to };
  }

  /** Why the range cannot be drawn logarithmic; nothing when it can. */
  public static refusedLogarithm(from: number, to: number): string | undefined {
    return AxisScale.holdsLogarithm({ from, to }) ? undefined : "Zero or less has no logarithm: the axis stays linear.";
  }
}
