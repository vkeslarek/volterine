/** What a failed run named, as it is marked on the sheet. */

import type { Component, Design } from "./Design";
import type { Segment } from "./Geometry";
import type { Found } from "./State";

/** The marks of a drawing. */
export class Flags {
  /** The components marked. */
  public readonly parts: readonly Component[];
  /** The wires marked. */
  public readonly wires: readonly Segment[];

  /** These marks. */
  private constructor(parts: readonly Component[], wires: readonly Segment[]) {
    this.parts = parts;
    this.wires = wires;
  }

  /** The marks of `found` on `design`; none once the drawing is no longer the one that ran. */
  public static of(found: Found | undefined, design: Design): Flags {
    if (found === undefined || !Flags.drawn(found.design, design)) {
      return new Flags([], []);
    }
    const names = new Set(found.issues.flatMap((issue) => issue.parts));
    const places = new Set(found.issues.flatMap((issue) => issue.wires));
    return new Flags(
      design.components.filter((component) => names.has(component.name)),
      design.wires.filter((_, place) => places.has(place)),
    );
  }

  /** Whether two designs hold one drawing, their run settings aside. */
  private static drawn(one: Design, other: Design): boolean {
    return (
      one.components === other.components &&
      one.wires === other.wires &&
      one.grounds === other.grounds &&
      one.labels === other.labels
    );
  }
}
