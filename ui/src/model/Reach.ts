/** How near the pointer must come to hit something: a least size on the screen, whatever the zoom. */

import type { Point } from "./Geometry";
import type { ProbeTarget, Sheet } from "./Sheet";
import type { Viewport } from "./Viewport";

/** The reaches of the pointer in grid steps. */
export class Reach {
  /** To a terminal or wire end, to start a wire: never so far as to take the middle of a part. */
  public static connector(viewport: Viewport): number {
    return viewport.reach(8, 0.5, 2);
  }

  /** To a wire, to take it. */
  public static wire(viewport: Viewport): number {
    return viewport.reach(6, 0.4, 2);
  }

  /** To a terminal, for a current probe that is dragged. */
  public static terminal(viewport: Viewport): number {
    return viewport.reach(24, 1, 4);
  }

  /** What the probe tool would read under the pointer; nothing when it is off the sheet. */
  public static under(sheet: Sheet, viewport: Viewport | undefined, world: Point | undefined): ProbeTarget | undefined {
    return viewport === undefined || world === undefined ? undefined : Reach.probe(sheet, viewport, world);
  }

  /** What the probe tool would read at a point of the plane. */
  public static probe(sheet: Sheet, viewport: Viewport, world: Point): ProbeTarget | undefined {
    return sheet.probeTarget(world, viewport.reach(12, 0.5, 2), viewport.reach(12, 0.5, Number.POSITIVE_INFINITY));
  }
}
