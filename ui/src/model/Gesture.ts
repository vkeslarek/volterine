/** A drag in progress on the sheet. */

import { Geometry, type Box, type Point } from "./Geometry";

/** What the pointer is doing while a button is held. */
export type Gesture =
  | { readonly kind: "pan"; readonly last: Point }
  | { readonly kind: "move"; readonly from: Point; readonly by: Point }
  | { readonly kind: "box"; readonly from: Point; readonly to: Point; readonly keeping: boolean };

/** Readings of a gesture. */
export class Gestures {
  /** The rectangle of a selection drag. */
  public static box(gesture: Extract<Gesture, { kind: "box" }>): Box {
    return Geometry.box(gesture.from, gesture.to);
  }

  /** Whether a move has left where it began. */
  public static moved(gesture: Gesture): boolean {
    return gesture.kind === "move" && (gesture.by[0] !== 0 || gesture.by[1] !== 0);
  }
}
