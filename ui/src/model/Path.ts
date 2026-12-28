/** A path of straight level and upright pieces, given by its points. */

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
}
