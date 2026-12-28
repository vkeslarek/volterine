/** A drag in progress on the sheet. */

import { Geometry, type Box, type Point, type Segment } from "./Geometry";

/** What the pointer is doing while a button is held. */
export type Gesture =
  | { readonly kind: "pan"; readonly last: Point }
  | { readonly kind: "move"; readonly from: Point; readonly by: Point }
  /** A piece of wire pressed: a drag tidies it, sliding it sideways with its ends left connected. */
  | {
      readonly kind: "slide";
      readonly wire: Segment;
      readonly from: Point;
      /** The last step that was allowed. */
      readonly by: Point;
      /** Whether its net was selected already, so that a click starts a wire. */
      readonly again: boolean;
      /** Whether the pointer is where the piece may not go. */
      readonly blocked: boolean;
      /** Whether the pointer has left the place of the press, so that the release is not a click. */
      readonly dragged: boolean;
    }
  | { readonly kind: "box"; readonly from: Point; readonly to: Point; readonly keeping: boolean };

/** Readings of a gesture. */
export class Gestures {
  /** The rectangle of a selection drag. */
  public static box(gesture: Extract<Gesture, { kind: "box" }>): Box {
    return Geometry.box(gesture.from, gesture.to);
  }

  /** The gesture when it drags parts or wires, which is what changes the drawing in view. */
  public static drag(gesture: Gesture | undefined): Gesture | undefined {
    return gesture?.kind === "move" || gesture?.kind === "slide" ? gesture : undefined;
  }

  /** Whether a move or a slide has left where it began. */
  public static moved(gesture: Gesture): boolean {
    return (gesture.kind === "move" || gesture.kind === "slide") && (gesture.by[0] !== 0 || gesture.by[1] !== 0);
  }
}
