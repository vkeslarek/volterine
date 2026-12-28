/** A path of straight level and upright pieces: its segments, and the places along it. */

import { Geometry, type Point, type Segment } from "./Geometry";

/** Readings of a path given by its points. */
export class Path {
  /** The wires of a path; pieces of no length are left out. */
  public static segments(points: readonly Point[]): Segment[] {
    return points.slice(1).flatMap((point, place) => {
      const from = points[place] ?? point;
      return Geometry.same(from, point) ? [] : [Geometry.segment(from, point)];
    });
  }

  /** The length of a path along the grid. */
  public static length(points: readonly Point[]): number {
    return Path.segments(points).reduce((sum, [x1, y1, x2, y2]) => sum + Math.abs(x2 - x1) + Math.abs(y2 - y1), 0);
  }

  /** How far along the path `point` is; nothing when it is not on it. */
  public static offset(points: readonly Point[], point: Point): number | undefined {
    let travelled = 0;
    for (const [place, end] of points.slice(1).entries()) {
      const start = points[place] ?? end;
      if (Geometry.liesOn(Geometry.segment(start, end), point)) {
        return travelled + Math.abs(point[0] - start[0]) + Math.abs(point[1] - start[1]);
      }
      travelled += Math.abs(end[0] - start[0]) + Math.abs(end[1] - start[1]);
    }
    return undefined;
  }

  /** The grid point `distance` along the path, at most its end. */
  public static at(points: readonly Point[], distance: number): Point {
    let left = Math.round(distance);
    for (const [place, end] of points.slice(1).entries()) {
      const start = points[place] ?? end;
      const length = Math.abs(end[0] - start[0]) + Math.abs(end[1] - start[1]);
      if (left <= length) {
        const share = length === 0 ? 0 : left / length;
        return Geometry.snap(start[0] + (end[0] - start[0]) * share, start[1] + (end[1] - start[1]) * share);
      }
      left -= length;
    }
    return points.at(-1) ?? [0, 0];
  }
}
