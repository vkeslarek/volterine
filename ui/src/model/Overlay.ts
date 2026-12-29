/** Where the marks over a plot stand: cursors, markers, the box being drawn and the values at the pointer. */

import type { PanePicture } from "../plot/Picture";
import type { Trace } from "../plot/Trace";
import { Tracks } from "../plot/Track";
import type { Curve } from "./Curve";
import { Curves } from "./Curve";
import type { Point } from "./Geometry";
import type { Cursor, PlotState } from "./Plot";
import { PlotLayout, type Drawn, type Frame } from "./PlotLayout";
import { CursorFacts } from "./Readings";
import { Readouts } from "./Readouts";

/** A vertical line of a cursor or a marker in one pane, with its dot on the curve it stands on. */
export interface Mark {
  readonly name: string;
  readonly kind: "cursor" | "marker";
  readonly x: number;
  readonly top: number;
  readonly bottom: number;
  /** Where the curve crosses it, when it does inside the pane. */
  readonly dot: number | undefined;
  readonly colour: number;
  /** The height its name is written at: a marker on a cursor's line writes it one line lower. */
  readonly nameAt: number;
  /** Whether its name is written here: once, on the first pane. */
  readonly lettered: boolean;
}

/** The place of a name under the top of a pane, the height of a line of names, and how close two names collide. */
const NAMED = 12;
const LINE = 13;
const CLOSE = 18;

/** Placing marks. */
export class OverlayMarks {
  /** The cursors and markers of `plot` in every pane, with the values read at cursors A and B. */
  public static of(
    plot: PlotState,
    frames: readonly Frame[],
    panes: readonly PanePicture[],
    atA: ReadonlyMap<number, number>,
    atB: ReadonlyMap<number, number>,
  ): Mark[] {
    const cursors: [string, Cursor | undefined, ReadonlyMap<number, number>][] = [
      ["A", plot.a, atA],
      ["B", plot.b, atB],
    ];
    const marks = panes.flatMap((pane, place) => {
      const frame = frames[place];
      const within = (cursor: Cursor) => {
        const share = pane.x.share(cursor.at);
        return share >= 0 && share <= 1 ? pane.box.left + share * pane.box.width : undefined;
      };
      const of = (name: string, kind: Mark["kind"], cursor: Cursor, values?: ReadonlyMap<number, number>): Mark[] => {
        const x = within(cursor);
        const drawn = frame?.drawn.find((each) => Curves.same(each.curve, cursor.curve));
        if (x === undefined) {
          return [];
        }
        const dot =
          drawn === undefined ? undefined : OverlayMarks.height(pane, drawn, values?.get(drawn.column), frame);
        const curve: Curve | undefined = drawn?.curve;
        const edges = { top: pane.box.top, bottom: pane.box.top + pane.box.height };
        const nameAt = edges.top + NAMED;
        return [{ name, kind, x, ...edges, dot, colour: curve?.colour ?? 0, nameAt, lettered: place === 0 }];
      };
      const held = cursors.flatMap(([name, cursor, values]) =>
        cursor === undefined ? [] : of(name, "cursor", cursor, values),
      );
      const marked = plot.markers
        .flatMap((marker) => of(marker.name, "marker", marker))
        .map((mark) =>
          held.some((cursor) => Math.abs(cursor.x - mark.x) < CLOSE) ? { ...mark, nameAt: mark.nameAt + LINE } : mark,
        );
      return [...held, ...marked];
    });
    return marks;
  }

  /** The values at the pointer as lines of text: the place of the scale, then each curve of the pane. */
  public static tip(
    frame: Frame,
    values: ReadonlyMap<number, number>,
    at: number,
    scale: { readonly name: string; readonly unit: string },
  ): string {
    const lines = frame.drawn.map((drawn) => {
      const value = PlotLayout.shown(drawn.shownAs, values.get(drawn.column) ?? Number.NaN);
      return `${drawn.name}: ${CursorFacts.read(value, { unit: drawn.unit, ...Readouts.level(drawn) })}`;
    });
    return [`${scale.name} ${CursorFacts.written(at, scale.unit)}`, ...lines].join("\n");
  }

  /** The class of the values at the pointer: they stand left of it near the right edge. */
  public static tipSide(pane: PanePicture, pointer: Point): string {
    return pointer[0] > pane.box.left + pane.box.width / 2 ? "plot-tip leftward" : "plot-tip";
  }

  /** The rubber box between two corners. */
  public static box(from: Point, to: Point): { x: number; y: number; width: number; height: number } {
    return {
      x: Math.min(from[0], to[0]),
      y: Math.min(from[1], to[1]),
      width: Math.abs(to[0] - from[0]),
      height: Math.abs(to[1] - from[1]),
    };
  }

  /** Where a value stands in its pane: what a bit with states holds, at the height its track draws that. */
  private static stood(drawn: Pick<Drawn, "signal">, value: number): number {
    const { states, bits } = drawn.signal;
    if (states === undefined || bits !== 1) {
      return value;
    }
    const held: Trace = { kind: "samples", x: new Float64Array(1), y: Float64Array.of(value) };
    const line = Tracks.line(held, states);
    return line.kind === "samples" ? (line.y[0] ?? value) : value;
  }

  /** Where the value of a curve falls in a pane, when inside it. */
  private static height(
    pane: PanePicture,
    drawn: Pick<Drawn, "column" | "side" | "shownAs" | "signal">,
    value: number | undefined,
    frame: Frame | undefined,
  ): number | undefined {
    if (value === undefined || frame === undefined) {
      return undefined;
    }
    const scale = (drawn.side === "right" ? (pane.right ?? pane.left) : pane.left).scale;
    const share = scale.share(OverlayMarks.stood(drawn, PlotLayout.shown(drawn.shownAs, value)));
    return share >= 0 && share <= 1 ? pane.box.top + (1 - share) * pane.box.height : undefined;
  }
}
