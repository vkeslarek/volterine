/** The sheet as it is drawn: while a selection is dragged, as it would be if it were let go. */

import type { Catalog } from "./Catalog";
import type { Design } from "./Design";
import type { Point } from "./Geometry";
import type { Selection } from "./Keys";
import { Moving, Transforms } from "./Moving";
import { Sheet } from "./Sheet";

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

  /** `design` with `selection` moved by `by`, when a drag is under way. */
  public static of(design: Design, selection: Selection, catalog: Catalog, by: Point | undefined): SheetPreview {
    const drawn = new Sheet(design, catalog);
    if (by === undefined || (by[0] === 0 && by[1] === 0)) {
      return new SheetPreview(drawn, selection);
    }
    const moved = new Moving(drawn, selection, Transforms.shift(by)).apply();
    return new SheetPreview(new Sheet(moved.design, catalog), new Set(moved.keys));
  }
}
