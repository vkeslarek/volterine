/** The pointer over the plot, and the keys that act where it is: fit, the two cursors and a marker. */

import { Fronts } from "./Fronts";
import type { PanePicture } from "../plot/Picture";
import type { Point } from "./Geometry";
import { Plot, type PlotState } from "./Plot";
import { PlotGestures } from "./PlotGestures";
import { PlotLayout, type Frame } from "./PlotLayout";
import { PlotLimits, type Extents } from "./PlotLimits";
import type { ResultAnalysis } from "./ResultAnswers";
import type { Results } from "./Results";
import { SNAP, Stepping, type Toward } from "./Stepping";
import type { Store } from "./Store";

/** What a plot shows now, as the pointer meets it. */
export interface PlotSight {
  readonly frames: readonly Frame[];
  readonly panes: readonly PanePicture[];
  readonly data?: Extents;
  /** The analysis the plot is of. */
  readonly analysis?: ResultAnalysis;
  /** Its cursors and curves. */
  readonly plot?: PlotState;
}

/** The arrows: which axis each moves, and which way. */
const ARROWS: Readonly<Record<string, readonly ["x" | "y", number]>> = {
  arrowleft: ["x", -0.1],
  arrowright: ["x", 0.1],
  arrowdown: ["y", -0.1],
  arrowup: ["y", 0.1],
};

/** The keys of a plot. */
export class PlotHover {
  /** Where the state is. */
  private readonly store: Store;
  /** For the values under a cursor. */
  private readonly results: Results;
  /** The pointer on a plot and the number of that plot; absent while it is elsewhere. */
  private pointer: { readonly at: Point; readonly card: number } | undefined;
  /** Where the hand was on the screen when the pointer was last taken. */
  private hand: Point | undefined;
  /** What each plot shows, by its number. */
  private readonly sights = new Map<number, PlotSight>();

  /** The keys over a plot of the results. */
  public constructor(store: Store, results: Results) {
    this.store = store;
    this.results = results;
  }

  /**
   * Takes where the pointer is over the plot `card`, the hand being at `hand` on the screen. When the hand is where it
   * was, the plot moved under it: the pointer stays at the place of the plot it was at.
   */
  public at(pointer: Point, card: number, hand: Point): void {
    if (this.pointer?.card !== card || !this.rests(hand)) {
      this.pointer = { at: pointer, card };
      this.hand = hand;
    }
  }

  /** Takes that the hand is at `hand`: when it left the place a plot took it at, the pointer is over none. */
  public moved(hand: Point): void {
    if (!this.rests(hand)) {
      this.pointer = undefined;
    }
  }

  /** Whether the hand is still where it was. */
  private rests([across, down]: Point): boolean {
    return this.hand !== undefined && this.hand[0] === across && this.hand[1] === down;
  }

  /** What each plot on the board shows now. */
  public seen(): Iterable<PlotSight> {
    return this.sights.values();
  }

  /** Takes that the plot `card` is on the board no more. */
  public gone(card: number): void {
    this.sights.delete(card);
  }

  /**
   * Takes what the plot `card` shows. When it takes another size under the pointer, as when the readings open beside
   * it, the pointer keeps its share of the frame: the next key acts on what was pointed at.
   */
  public seeing(card: number, sight: PlotSight): void {
    const at = this.pointer?.card === card ? this.pointer.at : undefined;
    const before = this.sight(card).panes;
    const place = at === undefined ? undefined : PlotGestures.spot(before, at)?.pane;
    const [from, to] = place === undefined ? [] : [before[place]?.box, sight.panes[place]?.box];
    if (at !== undefined && from !== undefined && to !== undefined) {
      const [across, down] = [(at[0] - from.left) / from.width, (at[1] - from.top) / from.height];
      this.pointer = { at: [to.left + across * to.width, to.top + down * to.height], card };
    }
    this.sights.set(card, sight);
  }

  /** Carries out the key `name` when the pointer is over a plot and the key is one of its own. */
  public press(name: string): boolean {
    const { at, card } = this.pointer ?? {};
    if (at === undefined || card === undefined) {
      return false;
    }
    const arrow = ARROWS[name];
    if (arrow !== undefined) {
      this.nudge(card, at, ...arrow);
    } else if (name === "f") {
      this.results.change((plot) => Plot.fitted(plot), card);
    } else if (name === "a" || name === "b") {
      void this.place(card, name, at);
    } else if (name === "[" || name === "]") {
      const { plot, frames } = this.sight(card);
      const [which] = plot === undefined ? [] : Stepping.cursors(plot, frames);
      if (which === undefined) {
        return false;
      }
      void this.step(card, which, name === "[" ? "previous" : "next");
    } else if (name === "m") {
      void this.mark(card, at);
    } else {
      return false;
    }
    return true;
  }

  /** Puts down `what` of the plot `card` at `at`: a cursor or a marker. */
  public put(card: number, what: "a" | "b" | "marker", at: Point): Promise<void> {
    return what === "marker" ? this.mark(card, at) : this.place(card, what, at);
  }

  /** Stands the cursor `which` of the plot `card` at the pointer, on the curve nearest to it. */
  public async place(card: number, which: "a" | "b", at: Point): Promise<void> {
    const cursor = await this.cursorAt(card, at);
    if (cursor !== undefined) {
      this.results.change((plot) => ({ ...plot, [which]: cursor }), card);
    }
  }

  /** Takes the cursor `which` of the plot `card`, on a digital signal, to the edge `toward` from it. */
  public async step(card: number, which: "a" | "b", toward: Toward, within = 0): Promise<void> {
    const { plot, frames, analysis } = this.sight(card);
    const tab = this.store.tab();
    const summary = tab === undefined ? undefined : Fronts.of(tab.results, analysis);
    if (tab === undefined || summary === undefined) {
      return;
    }
    const where = { directory: tab.directory, summary, frames };
    const at = await Stepping.found(this.results, where, plot?.[which], toward, within);
    if (at !== undefined) {
      this.results.change((current) => {
        const cursor = current[which];
        return cursor === undefined ? current : { ...current, [which]: { ...cursor, at } };
      }, card);
    }
  }

  /** Stands the cursor `which`, left near an edge of its digital signal, on that edge. */
  public async settle(card: number, which: "a" | "b"): Promise<void> {
    const { plot, panes } = this.sight(card);
    const cursor = plot?.[which];
    const [view] = panes;
    if (cursor !== undefined && view !== undefined) {
      await this.step(card, which, "nearest", PlotHover.near(view, cursor.at));
    }
  }

  /** How far along the scale of `view` an edge is near enough to `at`. */
  private static near(view: PanePicture, at: number): number {
    return Math.abs(view.x.value(view.x.share(at) + SNAP / view.box.width) - at);
  }

  /** What the plot `card` shows. */
  private sight(card: number): PlotSight {
    return this.sights.get(card) ?? { frames: [], panes: [] };
  }

  /** Moves what the pane under `at` shows. */
  private nudge(card: number, at: Point, zone: "x" | "y", share: number): void {
    const { panes, data = PlotLimits.NONE } = this.sight(card);
    const view = panes[PlotGestures.spot(panes, at)?.pane ?? 0];
    if (view !== undefined) {
      this.results.change((plot) => PlotGestures.nudged(plot, view, zone, share, data), card);
    }
  }

  /** Leaves a marker where the pointer is. */
  private async mark(card: number, at: Point): Promise<void> {
    const cursor = await this.cursorAt(card, at);
    if (cursor !== undefined) {
      this.results.change((plot) => Plot.marked(plot, cursor), card);
    }
  }

  /** The curve nearest to `at` in its pane and the place of the scale there. */
  private async cursorAt(card: number, at: Point) {
    const tab = this.store.tab();
    const sight = this.sight(card);
    const summary = tab === undefined ? undefined : Fronts.of(tab.results, sight.analysis);
    const spot = PlotGestures.spot(sight.panes, at);
    const view = spot === undefined ? undefined : sight.panes[spot.pane];
    const frame = spot === undefined ? undefined : sight.frames[spot.pane];
    if (tab === undefined || summary === undefined || view === undefined || frame === undefined) {
      return undefined;
    }
    const x = view.x.value((at[0] - view.box.left) / view.box.width);
    const columns = frame.drawn.map((drawn) => drawn.column);
    const values = await this.results.values(tab.directory, summary, columns, x);
    const distances = frame.drawn.map((drawn, place) => {
      const scale = (drawn.side === "right" ? (view.right ?? view.left) : view.left).scale;
      const value = PlotLayout.shown(drawn.shownAs, values[place] ?? Number.NaN);
      const down = view.box.top + (1 - scale.share(value)) * view.box.height;
      return Number.isFinite(down) ? Math.abs(down - at[1]) : Infinity;
    });
    const nearest = distances.indexOf(Math.min(...distances));
    const drawn = frame.drawn[nearest];
    if (drawn === undefined) {
      return undefined;
    }
    const cursor = { at: x, curve: drawn.curve };
    const where = { directory: tab.directory, summary, frames: sight.frames };
    const within = PlotHover.near(view, x);
    const edge = await Stepping.found(this.results, where, cursor, "nearest", within);
    return edge === undefined ? cursor : { ...cursor, at: edge };
  }
}
