/** What a failed run named, as it is marked on the sheet. */

import type { Component, Design } from "./Design";
import type { Box, Segment } from "./Geometry";
import { PartText } from "./PartText";
import type { Sheet } from "./Sheet";
import type { Found } from "./State";

/** How far a mark stands from what it goes round, in grid steps. */
const CLEAR = 0.4;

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

  /** The frame of a marked part: around its body and the lines written beside it, {@link CLEAR} steps clear. */
  public static frame(sheet: Sheet, component: Component): Box {
    const lines = PartText.placed(sheet).get(component.id);
    const written = lines === undefined ? [] : [lines.name, ...lines.values].filter((line) => line.text !== "");
    const boxes = [sheet.catalog.bounds(component), ...written.map((line) => PartText.box(line))];
    const [left, top, right, bottom] = [0, 1, 2, 3].map((side) =>
      (side < 2 ? Math.min : Math.max)(...boxes.map((box) => box[side] ?? 0)),
    );
    return [(left ?? 0) - CLEAR, (top ?? 0) - CLEAR, (right ?? 0) + CLEAR, (bottom ?? 0) + CLEAR];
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
