/** A drag in progress on the sheet. */

import { Geometry, type Box, type Point, type Segment } from "./Geometry";

/** The pixels a pointer travels before a press is a drag, so that a click with a tremor moves nothing. */
const THRESHOLD = 4;

/** Where a drag was pressed, on the screen and on the sheet. */
export interface Grip {
  readonly screen: Point;
  readonly world: Point;
}

/** A drag that moves something by whole grid steps from where it was pressed. */
interface Travel {
  readonly press: Grip;
  /** The last step that was allowed. */
  readonly by: Point;
  /** The step the pointer is at, allowed or not. */
  readonly tried: Point;
  /** Whether the pointer is where it may not go. */
  readonly blocked: boolean;
  /** Whether the pointer has left the place of the press, so that the release is not a click. */
  readonly dragged: boolean;
}

/** What the pointer is doing while a button is held. */
export type Gesture =
  | { readonly kind: "pan"; readonly last: Point }
  | ({ readonly kind: "move" } & Travel)
  /** A piece of wire pressed: a drag tidies it, sliding it sideways with its ends left connected. */
  | ({
      readonly kind: "slide";
      readonly wire: Segment;
      /** Whether its net was selected already, so that a click starts a wire. */
      readonly again: boolean;
    } & Travel)
  /** A current probe dragged: it goes from terminal to terminal and never comes off. */
  | {
      readonly kind: "reprobe";
      readonly probe: string;
      readonly press: Grip;
      /** From the terminal of the probe to where it was pressed. */
      readonly offset: Point;
      /** The terminal it would go to. */
      readonly to: string | undefined;
      readonly dragged: boolean;
    }
  | { readonly kind: "box"; readonly from: Point; readonly to: Point; readonly keeping: boolean };

/** A gesture that moves parts, marks or wires. */
export type Drag = Extract<Gesture, { kind: "move" | "slide" | "reprobe" }>;

/** Readings of a gesture. */
export class Gestures {
  /** A travel that has not left the press. */
  public static pressed(press: Grip): Travel {
    return { press, by: [0, 0], tried: [0, 0], blocked: false, dragged: false };
  }

  /** The rectangle of a selection drag. */
  public static box(gesture: Extract<Gesture, { kind: "box" }>): Box {
    return Geometry.box(gesture.from, gesture.to);
  }

  /** The gesture when it drags parts or wires, which is what changes the drawing in view. */
  public static drag(gesture: Gesture | undefined): Drag | undefined {
    return gesture?.kind === "move" || gesture?.kind === "slide" || gesture?.kind === "reprobe" ? gesture : undefined;
  }

  /** Whether the pointer at `screen` has dragged: it did before, or it is now far enough from the press. */
  public static started(gesture: Drag, screen: Point): boolean {
    const [across, down] = Geometry.between(gesture.press.screen, screen);
    return gesture.dragged || Math.hypot(across, down) >= THRESHOLD;
  }

  /** The grid step the pointer has travelled, at `world`, from the press. */
  public static step(press: Grip, world: Point): Point {
    return Geometry.snap(world[0] - press.world[0], world[1] - press.world[1]);
  }

  /** Whether a move or a slide has left where it began. */
  public static moved(gesture: Gesture): boolean {
    return (gesture.kind === "move" || gesture.kind === "slide") && (gesture.by[0] !== 0 || gesture.by[1] !== 0);
  }
}
