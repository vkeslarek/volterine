/** What happens at the far end of a piece of wire that slides across itself. */

import { Geometry, type Point, type Segment } from "./Geometry";

/** The far ends of pieces that slide, among wires whose ends are held where `isHeld` says. */
export class Stretching {
  /** Whether something that does not slide with the wire holds a point. */
  private readonly isHeld: (at: Point) => boolean;

  /** A stretching over what `isHeld` holds. */
  public constructor(isHeld: (at: Point) => boolean) {
    this.isHeld = isHeld;
  }

  /**
   * `wires`, without the piece that slides, after its end at `at` took `step`, which is across the piece: the one wire
   * that meets it at a corner grows or shrinks; a free end just slides; held in any other way, a new piece joins the old
   * place to the new one.
   */
  public follow(wires: readonly Segment[], at: Point, step: Point): Segment[] {
    if (Geometry.same(step, [0, 0])) {
      return [...wires];
    }
    const meeting = wires.filter((wire) => Geometry.ends(wire).some((end) => Geometry.same(end, at)));
    const to = Geometry.add(at, step);
    const [only] = meeting;
    if (!this.isHeld(at) && meeting.length === 0) {
      return [...wires];
    }
    if (!this.isHeld(at) && meeting.length === 1 && only !== undefined && Stretching.runs(only, step)) {
      const far = Geometry.other(only, at);
      const stretched = Geometry.same(far, to) ? [] : [Geometry.segment(far, to)];
      return [...wires.filter((wire) => wire !== only), ...stretched];
    }
    return [...wires, Geometry.segment(at, to)];
  }

  /** Whether `wire` runs the way of `step`. */
  private static runs(wire: Segment, step: Point): boolean {
    return step[0] === 0 ? wire[0] === wire[2] : wire[1] === wire[3];
  }
}
