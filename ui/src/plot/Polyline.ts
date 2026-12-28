/**
 * A curve of few rows as the runs of points that are stroked: no more than four to a column of pixels, and nothing far
 * outside the frame. A canvas handed hundreds of rows on one column, or lines of a million pixels, may draw lines that
 * are not there.
 */

import type { Box } from "./Picture";

/** A point in pixels of the plot. */
export type Dot = readonly [number, number];

/** How far outside its frame a line is kept, so that its ends are not seen. */
const BEYOND = 4;

/** The runs of a curve. */
export class Polyline {
  /**
   * The runs of `points` inside `box`: a point that is not a number breaks the line, as does leaving the frame. A run of
   * one point is a lone row.
   */
  public static runs(points: readonly Dot[], box: Box): Dot[][] {
    const runs: Dot[][] = [];
    let run: Dot[] = [];
    for (const point of points) {
      if (Number.isFinite(point[0]) && Number.isFinite(point[1])) {
        run.push(point);
      } else if (run.length > 0) {
        runs.push(run);
        run = [];
      }
    }
    if (run.length > 0) {
      runs.push(run);
    }
    return runs.flatMap((each) => Polyline.clipped(Polyline.thinned(each), box));
  }

  /** Of the points that follow one another in one column: the first, the least, the greatest and the last. */
  private static thinned(run: readonly Dot[]): Dot[] {
    const thin: Dot[] = [];
    let start = 0;
    for (let place = 1; place <= run.length; place += 1) {
      const next = run[place];
      if (next !== undefined && Math.floor(next[0]) === Math.floor(run[start]?.[0] ?? 0)) {
        continue;
      }
      thin.push(...Polyline.column(run.slice(start, place)));
      start = place;
    }
    return thin;
  }

  /** The points of one column that show all of it, in their order. */
  private static column(points: readonly Dot[]): Dot[] {
    if (points.length <= 4) {
      return [...points];
    }
    let least = 0;
    let greatest = 0;
    points.forEach(([, down], place) => {
      least = down < (points[least]?.[1] ?? down) ? place : least;
      greatest = down > (points[greatest]?.[1] ?? down) ? place : greatest;
    });
    const places = new Set([0, least, greatest, points.length - 1]);
    return points.filter((_, place) => places.has(place));
  }

  /** The parts of a run inside the frame and a little beyond. */
  private static clipped(run: readonly Dot[], box: Box): Dot[][] {
    const [only, second] = run;
    if (second === undefined) {
      return only !== undefined && Polyline.within(only, only, box) !== undefined ? [[only]] : [];
    }
    const parts: Dot[][] = [];
    for (let place = 1; place < run.length; place += 1) {
      const segment = Polyline.within(run[place - 1] ?? second, run[place] ?? second, box);
      if (segment === undefined) {
        continue;
      }
      const [from, to] = segment;
      const part = parts.at(-1);
      const end = part?.at(-1);
      if (end?.[0] === from[0] && end[1] === from[1]) {
        part?.push(to);
      } else {
        parts.push([from, to]);
      }
    }
    return parts;
  }

  /** The part of the line from `from` to `to` that is in the frame and a little beyond; none when it passes by. */
  private static within(from: Dot, to: Dot, box: Box): [Dot, Dot] | undefined {
    const across = to[0] - from[0];
    const down = to[1] - from[1];
    const edges = [
      [-across, from[0] - (box.left - BEYOND)],
      [across, box.left + box.width + BEYOND - from[0]],
      [-down, from[1] - (box.top - BEYOND)],
      [down, box.top + box.height + BEYOND - from[1]],
    ] as const;
    let start = 0;
    let end = 1;
    for (const [towards, room] of edges) {
      if (towards === 0) {
        if (room < 0) {
          return undefined;
        }
      } else if (towards < 0) {
        start = Math.max(start, room / towards);
      } else {
        end = Math.min(end, room / towards);
      }
    }
    if (start > end) {
      return undefined;
    }
    const at = (share: number): Dot => [from[0] + across * share, from[1] + down * share];
    return [start === 0 ? from : at(start), end === 1 ? to : at(end)];
  }
}
