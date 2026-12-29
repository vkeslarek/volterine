/** What the pointer does on a plot: zoom at the wheel, what the tool in hand does, and drag of an axis or a cursor. */

import { AxisScale, type Range } from "../plot/AxisScale";
import type { PanePicture } from "../plot/Picture";
import type { Point } from "./Geometry";
import type { PlotState } from "./Plot";
import type { PlotTool } from "./PlotTool";
import { PlotLimits, type Extents } from "./PlotLimits";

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
  /** A drag along an axis, which stretches it about where it was taken. */
  | {
      readonly kind: "stretch";
      readonly pane: number;
      readonly zone: Exclude<Zone, "frame">;
      readonly from: Point;
      readonly view: PanePicture;
    }
  | { readonly kind: "cursor"; readonly which: "a" | "b"; readonly pane: number }
  /** A press with a tool that puts something down where it is let go. */
  | { readonly kind: "put"; readonly what: "a" | "b" | "marker"; readonly pane: number };

/** A button going down on a plot. */
export interface PlotPress {
  readonly at: Point;
  readonly button: number;
  readonly control: boolean;
  readonly shift: boolean;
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

  /** The class that shapes the pointer: a drag under way, or an axis under it that a drag would stretch. */
  public static pointerShape(gesture: PlotGesture | undefined, spot: Spot | undefined, tool: PlotTool): string {
    if (gesture?.kind === "pan") {
      return "cursor-pan";
    }
    const zone = gesture?.kind === "stretch" ? gesture.zone : gesture === undefined ? spot?.zone : undefined;
    if (zone === undefined || zone === "frame") {
      return zone === "frame" && tool === "move" ? "cursor-move" : "";
    }
    return zone === "x" ? "cursor-x" : "cursor-y";
  }

  /**
   * The gesture a press starts with `tool` in hand. Ctrl with a drag and the middle button move, Shift with a drag takes
   * a box and the numbers of an axis stretch it, whatever the tool; a cursor's line is taken by those that put nothing
   * down.
   */
  public static press(
    plot: PlotState,
    panes: readonly PanePicture[],
    press: PlotPress,
    tool: PlotTool,
  ): PlotGesture | undefined {
    const spot = PlotGestures.spot(panes, press.at);
    const view = spot === undefined ? undefined : panes[spot.pane];
    if (spot === undefined || view === undefined) {
      return undefined;
    }
    const pans = press.button === 1 || (press.button === 0 && press.control);
    if (pans) {
      return { kind: "pan", pane: spot.pane, zone: spot.zone, from: press.at, view };
    }
    if (press.button !== 0) {
      return undefined;
    }
    if (spot.zone !== "frame") {
      return { kind: "stretch", pane: spot.pane, zone: spot.zone, from: press.at, view };
    }
    if (tool === "zoom" || tool === "move") {
      return PlotGestures.dragging(plot, view, spot, press, tool);
    }
    return press.shift
      ? { kind: "box", pane: spot.pane, from: press.at, to: press.at }
      : { kind: "put", what: tool, pane: spot.pane };
  }

  /** The gesture of a press inside a frame with a tool that puts nothing down. */
  private static dragging(
    plot: PlotState,
    view: PanePicture,
    spot: Spot,
    press: PlotPress,
    tool: "move" | "zoom",
  ): PlotGesture {
    const near = (["a", "b"] as const).find((which) => {
      const cursor = plot[which];
      const across = cursor === undefined ? Infinity : view.box.left + view.x.share(cursor.at) * view.box.width;
      return Math.abs(across - press.at[0]) <= REACH;
    });
    if (near !== undefined && !press.shift) {
      return { kind: "cursor", which: near, pane: spot.pane };
    }
    return tool === "move" && !press.shift
      ? { kind: "pan", pane: spot.pane, zone: spot.zone, from: press.at, view }
      : { kind: "box", pane: spot.pane, from: press.at, to: press.at };
  }

  /** The plot as a pan to `at` leaves it, with data kept in sight. */
  public static panned(
    plot: PlotState,
    gesture: Extract<PlotGesture, { kind: "pan" }>,
    at: Point,
    data: Extents,
  ): PlotState {
    const { view, zone, from } = gesture;
    const across = (from[0] - at[0]) / view.box.width;
    const down = (at[1] - from[1]) / view.box.height;
    let next = plot;
    if (zone === "frame" || zone === "x") {
      next = PlotGestures.across(next, view, view.x.panned(across), data, "pan");
    }
    for (const side of ["left", "right"] as const) {
      const axis = PlotGestures.vertical(view, side);
      if (axis !== undefined && (zone === side || (zone === "frame" && Math.abs(at[1] - from[1]) > SMALL))) {
        next = PlotGestures.along(next, view, side, axis.scale.panned(down), data, "pan");
      }
    }
    return next;
  }

  /**
   * The plot as a drag along an axis to `at` leaves it: up or right magnifies, about the value where the axis was
   * taken.
   */
  public static stretched(
    plot: PlotState,
    gesture: Extract<PlotGesture, { kind: "stretch" }>,
    at: Point,
    data: Extents,
  ): PlotState {
    const { view, zone, from } = gesture;
    const { box } = view;
    if (zone === "x") {
      const factor = PlotGestures.magnified(view.x, (2 * (at[0] - from[0])) / box.width);
      return PlotGestures.across(plot, view, view.x.zoomedAt((from[0] - box.left) / box.width, factor), data, "zoom");
    }
    const axis = PlotGestures.vertical(view, zone);
    if (axis === undefined) {
      return plot;
    }
    const factor = PlotGestures.magnified(axis.scale, (2 * (from[1] - at[1])) / box.height);
    const next = axis.scale.zoomedAt(1 - (from[1] - box.top) / box.height, factor);
    return PlotGestures.along(plot, view, zone, next, data, "zoom");
  }

  /** The vertical axis of `side` that a gesture moves: a track has none. */
  private static vertical(view: PanePicture, side: "left" | "right") {
    return view.track === undefined ? view[side] : undefined;
  }

  /**
   * How much a drag of `length` halves of a frame magnifies `scale`: never past what numbers tell apart, so that a long
   * drag stays at its end.
   */
  private static magnified(scale: AxisScale, length: number): number {
    return Math.max(1e-9, Math.min(Math.exp(length), PlotLimits.magnifiable(scale)));
  }

  /** How far the arrow `key` moves the axis of `side`, as a share of what it shows; nothing for another key. */
  public static arrow(side: Exclude<Zone, "frame">, key: string): number | undefined {
    const [less, more] = side === "x" ? ["ArrowLeft", "ArrowRight"] : ["ArrowDown", "ArrowUp"];
    if (key === less) {
      return -0.1;
    }
    return key === more ? 0.1 : undefined;
  }

  /** The plot as a key moves the scale, or the vertical axes, by `share` of what they show. */
  public static nudged(
    plot: PlotState,
    view: PanePicture,
    zone: "x" | "y" | "left" | "right",
    share: number,
    data: Extents,
  ): PlotState {
    if (zone === "x") {
      return PlotGestures.across(plot, view, view.x.panned(share), data, "pan");
    }
    let next = plot;
    for (const side of ["left", "right"] as const) {
      const axis = PlotGestures.vertical(view, side);
      if (axis !== undefined && (zone === "y" || zone === side)) {
        next = PlotGestures.along(next, view, side, axis.scale.panned(share), data, "pan");
      }
    }
    return next;
  }

  /** The plot as the wheel turned by `factor` at `at` leaves it; with `vertical`, its vertical axes alone. */
  public static wheeled(
    plot: PlotState,
    panes: readonly PanePicture[],
    at: Point,
    turn: { readonly factor: number; readonly vertical: boolean },
    data: Extents,
  ): PlotState {
    const spot = PlotGestures.spot(panes, at);
    const view = spot === undefined ? undefined : panes[spot.pane];
    if (spot === undefined || view === undefined) {
      return plot;
    }
    const { factor, vertical } = turn;
    const across = (at[0] - view.box.left) / view.box.width;
    const up = 1 - (at[1] - view.box.top) / view.box.height;
    const onlyY = vertical || spot.zone === "left" || spot.zone === "right";
    if (!onlyY) {
      return PlotGestures.across(plot, view, view.x.zoomedAt(across, factor), data, "zoom");
    }
    let next = plot;
    for (const side of ["left", "right"] as const) {
      const axis = PlotGestures.vertical(view, side);
      if (axis !== undefined && (spot.zone === "frame" || spot.zone === "x" || spot.zone === side)) {
        next = PlotGestures.along(next, view, side, axis.scale.zoomedAt(up, factor), data, "zoom");
      }
    }
    return next;
  }

  /** One step of zoom of one axis, as its buttons ask: the scale about its middle, a vertical axis about its curves. */
  public static stepped(
    plot: PlotState,
    view: PanePicture,
    side: Exclude<Zone, "frame">,
    factor: number,
    data: Extents,
  ): PlotState {
    if (side === "x") {
      return PlotGestures.across(plot, view, view.x.zoomedAt(0.5, factor), data, "zoom");
    }
    const axis = view[side];
    if (axis === undefined) {
      return plot;
    }
    const middle = data.body[axis.unit];
    const share = middle === undefined ? Number.NaN : axis.scale.share(middle);
    const held = share >= 0 && share <= 1 ? share : 0.5;
    return PlotGestures.along(plot, view, side, axis.scale.zoomedAt(held, factor), data, "zoom");
  }

  /** `plot` with one axis fitted to what shows again. */
  public static fittedAxis(plot: PlotState, view: PanePicture, side: Exclude<Zone, "frame">): PlotState {
    if (side === "x") {
      return { ...plot, x: undefined };
    }
    const unit = view[side]?.unit ?? "";
    const { [unit]: range, ...y } = plot.y;
    const { [unit]: taken, ...cut } = plot.cut;
    return range === undefined && taken === undefined ? plot : { ...plot, y, cut };
  }

  /**
   * The plot zoomed to the box from `from` to `to`; a box that is flat one way zooms the other alone, and a click
   * leaves the plot.
   */
  public static boxed(plot: PlotState, view: PanePicture, from: Point, to: Point, data: Extents): PlotState {
    const { box } = view;
    const across = (x: number) => Math.min(1, Math.max(0, (x - box.left) / box.width));
    const up = (y: number) => Math.min(1, Math.max(0, 1 - (y - box.top) / box.height));
    const wide = Math.abs(to[0] - from[0]) > SMALL;
    const tall = Math.abs(to[1] - from[1]) > SMALL;
    let next = wide
      ? PlotGestures.across(plot, view, view.x.between(across(from[0]), across(to[0])), data, "zoom")
      : plot;
    for (const side of ["left", "right"] as const) {
      const axis = view[side];
      if (axis !== undefined && tall) {
        next = PlotGestures.along(next, view, side, axis.scale.between(up(from[1]), up(to[1])), data, "zoom");
      }
    }
    return next;
  }

  /** `plot` with its scale asked to be `next`, held within reach of the data. */
  public static across(
    plot: PlotState,
    view: PanePicture,
    next: AxisScale,
    data: Extents,
    motion: "zoom" | "pan",
  ): PlotState {
    return { ...plot, x: PlotGestures.range(PlotLimits.held(view.x, next, data.x, motion)) };
  }

  /** `plot` with the vertical axis of `side` asked to be `next`, held within reach of its curves. */
  private static along(
    plot: PlotState,
    view: PanePicture,
    side: "left" | "right",
    next: AxisScale,
    data: Extents,
    motion: "zoom" | "pan",
  ): PlotState {
    const axis = view[side];
    if (axis === undefined) {
      return plot;
    }
    return PlotGestures.ranged(
      plot,
      axis.unit,
      PlotLimits.held(axis.scale, next, PlotGestures.whole(view, side, data), motion),
    );
  }

  /** The data that holds the axis of `side`: that of both when the two are drawn as one. */
  private static whole(view: PanePicture, side: "left" | "right", data: Extents): Range | undefined {
    const units = [view[side]?.unit ?? ""];
    if (view.right?.scale.same(view.left.scale) === true) {
      units.push(view[side === "left" ? "right" : "left"]?.unit ?? "");
    }
    const found = units.flatMap((unit) => data.y[unit] ?? []);
    if (found.length === 0) {
      return undefined;
    }
    return { from: Math.min(...found.map((each) => each.from)), to: Math.max(...found.map((each) => each.to)) };
  }

  /** `plot` with the range of the unit `unit` set by hand, which is no longer a cut. */
  public static ranged(plot: PlotState, unit: string, scale: AxisScale): PlotState {
    const { [unit]: taken, ...cut } = plot.cut;
    const y = { ...plot.y, [unit]: PlotGestures.range(scale) };
    return { ...plot, y, cut: taken === undefined ? plot.cut : cut };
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
