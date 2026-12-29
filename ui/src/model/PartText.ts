/** Where the name and the value of a placed part are written. */

import type { Catalog } from "./Catalog";
import { Caption } from "./Caption";
import { Cover } from "./Cover";
import type { Component, Design } from "./Design";
import type { Box } from "./Geometry";
import type { Sheet } from "./Sheet";

/** The width of a letter of the sheet's text, in grid steps. */
const LETTER = 0.57;

/** A line of text on the sheet: its anchor point, which end of it or its middle stands there, and the words. */
export interface Line {
  readonly x: number;
  readonly y: number;
  readonly anchor: "start" | "middle" | "end";
  readonly text: string;
}

/** The name and the values of one part. */
export interface Lines {
  readonly name: Line;
  readonly values: readonly Line[];
}

/** The lines beside a part. */
export class PartText {
  /** What was worked out for each drawing. */
  private static readonly written = new WeakMap<Design, ReadonlyMap<string, Lines>>();

  /**
   * The lines of every part of `sheet`, by identity. Those of an upright part stand right of it, and left of it when a
   * wire runs where they would be and the left has room.
   */
  public static placed(sheet: Sheet): ReadonlyMap<string, Lines> {
    let found = PartText.written.get(sheet.design);
    if (found === undefined) {
      found = PartText.lay(sheet);
      PartText.written.set(sheet.design, found);
    }
    return found;
  }

  /** Whether the lines of the part of identity `id` stand left of it on `sheet`. */
  public static leftward(sheet: Sheet, id: string): boolean {
    return PartText.placed(sheet).get(id)?.name.anchor === "end";
  }

  /** What a line of text covers. */
  public static box({ x, y, anchor, text }: Line): Box {
    const wide = text.length * LETTER;
    const before = { start: 0, middle: wide / 2, end: wide }[anchor];
    return [x - before, y - 0.75, x - before + wide, y + 0.2];
  }

  /** The name and the values of `component`: over and under it, or beside it, as {@link Caption.place} says. */
  public static of(component: Component, catalog: Catalog, left = false): Lines {
    const box = catalog.bounds(component);
    const [from, , , bottom] = box;
    const pins = catalog.terminals(component).map((terminal) => terminal.at);
    const { over, at } = Caption.place(box, pins);
    const side = left ? "end" : "start";
    const anchor = over ? "middle" : side;
    const x = !over && left ? from - 0.3 : at[0];
    const y = at[1];
    return {
      name: { x, y, anchor, text: component.name },
      values: Caption.lines(component, catalog).map((text, place) => ({
        x,
        y: (over ? bottom + 1 : y + 1.1) + place * 1.1,
        anchor,
        text,
      })),
    };
  }

  /** Lays every part's lines, then moves to the left those that a wire runs over. */
  private static lay(sheet: Sheet): Map<string, Lines> {
    const { catalog, design } = sheet;
    const wires = new Cover();
    const drawn = new Cover();
    for (const [x1, y1, x2, y2] of design.wires) {
      const box: Box = [Math.min(x1, x2), Math.min(y1, y2) - 0.1, Math.max(x1, x2) + 0.1, Math.max(y1, y2) + 0.1];
      wires.add(box);
      drawn.add(box);
    }
    for (const box of [
      ...design.grounds.map((ground) => sheet.groundExtent(ground)),
      ...design.labels.map((label) => sheet.labelExtent(label)),
    ]) {
      drawn.add(box);
    }
    const laid = new Map(design.components.map((each) => [each.id, PartText.of(each, catalog, false)]));
    for (const component of design.components) {
      drawn.add(catalog.bounds(component));
      PartText.boxes(laid.get(component.id)).forEach((box) => {
        drawn.add(box);
      });
    }
    for (const component of design.components) {
      const right = PartText.boxes(laid.get(component.id));
      const other = PartText.of(component, catalog, true);
      const upright = other.name.anchor === "end";
      const crossed = right.some((box) => !wires.free(box));
      const left = PartText.boxes(other);
      if (upright && crossed && left.every((box) => drawn.free(box))) {
        laid.set(component.id, other);
        left.forEach((box) => {
          drawn.add(box);
        });
      }
    }
    return laid;
  }

  /** What the lines of one part cover. */
  private static boxes(lines: Lines | undefined): Box[] {
    const all = lines === undefined ? [] : [lines.name, ...lines.values];
    return all.filter((line) => line.text !== "").map((line) => PartText.box(line));
  }
}
