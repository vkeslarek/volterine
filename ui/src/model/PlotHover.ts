/** The pointer over the plot, and the keys that act where it is: fit, the two cursors and a marker. */

import type { PanePicture } from "../plot/Picture";
import type { Point } from "./Geometry";
import { Plot } from "./Plot";
import { PlotGestures } from "./PlotGestures";
import { PlotLayout, type Frame } from "./PlotLayout";
import { PlotLimits, type Extents } from "./PlotLimits";
import { Results } from "./Results";
import type { Store } from "./Store";

/** What a plot shows now, as the pointer meets it. */
export interface PlotSight {
  readonly frames: readonly Frame[];
  readonly panes: readonly PanePicture[];
  readonly data?: Extents;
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
  /** The pointer on the plot; absent while it is elsewhere. */
  private pointer: Point | undefined;
  /** What the plot shows. */
  private sight: PlotSight = { frames: [], panes: [] };

  /** The keys over a plot of the results. */
  public constructor(store: Store, results: Results) {
    this.store = store;
    this.results = results;
  }

  /** Takes where the pointer is over the plot, or that it left. */
  public at(pointer: Point | undefined): void {
    this.pointer = pointer;
  }

  /** Takes what the plot shows. */
  public seeing(sight: PlotSight): void {
    this.sight = sight;
  }

  /** Carries out the key `name` when the pointer is over the plot and the key is one of its own. */
  public press(name: string): boolean {
    const at = this.pointer;
    if (at === undefined) {
      return false;
    }
    const arrow = ARROWS[name];
    if (arrow !== undefined) {
      this.nudge(at, ...arrow);
    } else if (name === "f") {
      this.results.change((plot) => Plot.fitted(plot));
    } else if (name === "a" || name === "b") {
      void this.place(name, at);
    } else if (name === "m") {
      void this.mark(at);
    } else {
      return false;
    }
    return true;
  }

  /** Moves what the pane under `at` shows. */
  private nudge(at: Point, zone: "x" | "y", share: number): void {
    const spot = PlotGestures.spot(this.sight.panes, at);
    const view = this.sight.panes[spot?.pane ?? 0];
    if (view !== undefined) {
      const data = this.sight.data ?? PlotLimits.NONE;
      this.results.change((plot) => PlotGestures.nudged(plot, view, zone, share, data));
    }
  }

  /** Stands the cursor `which` at the pointer, on the curve nearest to it. */
  public async place(which: "a" | "b", at: Point): Promise<void> {
    const cursor = await this.cursorAt(at);
    if (cursor !== undefined) {
      this.results.change((plot) => ({ ...plot, [which]: cursor }));
    }
  }

  /** Leaves a marker where the pointer is. */
  private async mark(at: Point): Promise<void> {
    const cursor = await this.cursorAt(at);
    if (cursor !== undefined) {
      this.results.change((plot) => Plot.marked(plot, cursor));
    }
  }

  /** The curve nearest to `at` in its pane and the place of the scale there. */
  private async cursorAt(at: Point) {
    const tab = this.store.tab();
    const summary = Results.shown(tab);
    const spot = PlotGestures.spot(this.sight.panes, at);
    const view = spot === undefined ? undefined : this.sight.panes[spot.pane];
    const frame = spot === undefined ? undefined : this.sight.frames[spot.pane];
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
    return drawn === undefined ? undefined : { at: x, curve: drawn.curve };
  }
}
