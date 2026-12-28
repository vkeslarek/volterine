/** Removing the ends of wire that hang after something was taken away. */

import { Geometry, type Point, type Segment } from "./Geometry";

/** Cutting back loose ends. */
export class Pruning {
  /** The ends of `wires` where one wire stops and nothing else is. */
  public static looseEnds(wires: readonly Segment[], holds: (at: Point) => boolean): Point[] {
    return wires
      .flatMap((wire) => Geometry.ends(wire))
      .filter((end) => !holds(end) && wires.filter((wire) => Geometry.liesOn(wire, end)).length === 1);
  }

  /**
   * `wires` without those that hang from `loose` points: a wire that alone ends at a point where nothing `holds` it is
   * removed, and so on along the path, up to a pin, a mark or a junction.
   */
  public static stubs(wires: readonly Segment[], loose: readonly Point[], holds: (at: Point) => boolean): Segment[] {
    let left = [...wires];
    const waiting = [...loose];
    for (let at = waiting.pop(); at !== undefined; at = waiting.pop()) {
      const point = at;
      const meeting = left.filter((wire) => Geometry.liesOn(wire, point));
      const [only] = meeting;
      if (holds(point) || meeting.length !== 1 || only === undefined) {
        continue;
      }
      const [start, end] = Geometry.ends(only);
      if (!Geometry.same(start, point) && !Geometry.same(end, point)) {
        continue;
      }
      left = left.filter((wire) => wire !== only);
      waiting.push(Geometry.same(start, point) ? end : start);
    }
    return left;
  }
}
