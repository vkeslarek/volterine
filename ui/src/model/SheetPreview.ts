/** The sheet as it is drawn: while a selection is dragged, as it would be if it were let go. */

import type { Catalog } from "./Catalog";
import type { Design } from "./Design";
import { Fields } from "./Fields";
import { Gestures, type Gesture } from "./Gesture";
import type { Selection } from "./Keys";
import { Moving, Transforms } from "./Moving";
import { Sheet, type Edited } from "./Sheet";
import { Sliding } from "./Sliding";

/** A sheet and what is selected on it. */
export class SheetPreview {
  /** The sheet to draw. */
  public readonly sheet: Sheet;
  /** The selection on it. */
  public readonly selection: Selection;

  /** A preview of these. */
  private constructor(sheet: Sheet, selection: Selection) {
    this.sheet = sheet;
    this.selection = selection;
  }

  /** `design` as the drag under way would leave it; as it is when the drag cannot be made. */
  public static of(design: Design, selection: Selection, catalog: Catalog, gesture: Gesture | undefined): SheetPreview {
    const drawn = new Sheet(design, catalog);
    const moved = gesture === undefined ? undefined : SheetPreview.dragged(drawn, selection, gesture);
    return moved === undefined
      ? new SheetPreview(drawn, selection)
      : new SheetPreview(new Sheet(moved.design, catalog), new Set(moved.keys));
  }

  /** What the drag does to the drawing; nothing for one that does nothing to it. */
  private static dragged(drawn: Sheet, selection: Selection, gesture: Gesture): Edited | undefined {
    if (gesture.kind === "reprobe") {
      return gesture.to === undefined ? undefined : Fields.reattached(drawn, gesture.probe, gesture.to);
    }
    if (!Gestures.moved(gesture)) {
      return undefined;
    }
    if (gesture.kind === "move") {
      return new Moving(drawn, selection, Transforms.shift(gesture.by)).apply();
    }
    return gesture.kind === "slide" ? new Sliding(drawn, gesture.wire, gesture.by).apply() : undefined;
  }
}
