/** Where the name and the value of a placed part are written. */

import type { Catalog } from "./Catalog";
import { Caption } from "./Caption";
import { Cover } from "./Cover";
import type { Component, Design } from "./Design";
import type { Box, Point } from "./Geometry";
import type { Sheet } from "./Sheet";

/** The width of a letter of the sheet's text, in grid steps. */
const LETTER = 0.57;

/** Half the side of the square the mark of a pin takes, its ring included, in grid steps. */
const MARK = 0.55;

/** How far a line is pushed at a time, and how often at most. */
const STEP = 0.25;
const STEPS = 16;

/** How many steps the name and the values of a part are pushed away from it, to stand clear of pins. */
export interface Push {
  readonly name: number;
  readonly values: number;
}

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
  readonly push: Push;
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

  /** What a line of text covers. */
  public static box({ x, y, anchor, text }: Line): Box {
    const wide = text.length * LETTER;
    const before = { start: 0, middle: wide / 2, end: wide }[anchor];
    return [x - before, y - 0.75, x - before + wide, y + 0.2];
  }

  /** The squares the pins of `components` take, with their marks. */
  public static pins(components: readonly Component[], catalog: Catalog): Cover {
    const taken = new Cover();
    for (const component of components) {
      for (const {
        at: [x, y],
      } of catalog.terminals(component)) {
        taken.add([x - MARK, y - MARK, x + MARK, y + MARK]);
      }
    }
    return taken;
  }

  /**
   * The name and the values of `component`: over and under it, or beside it, as {@link Caption.place} says, and pushed
   * away from it until they stand on none of the pins `taken`; `push` when that was worked out before.
   */
  public static of(
    component: Component,
    catalog: Catalog,
    left = false,
    push?: Push,
    taken: Cover = PartText.pins([component], catalog),
  ): Lines {
    const box = catalog.bounds(component);
    const [from, , , bottom] = box;
    const pins = catalog.terminals(component).map((terminal) => terminal.at);
    const { over, at } = Caption.place(box, pins);
    const side = left ? "end" : "start";
    const anchor = over ? "middle" : side;
    const x = !over && left ? from - 0.3 : at[0];
    const y = at[1];
    const name: Line = { x, y, anchor, text: component.name };
    const values: readonly Line[] = Caption.lines(component, catalog).map((text, place) => ({
      x,
      y: (over ? bottom + 1 : y + 1.1) + place * 1.1,
      anchor,
      text,
    }));
    // Away from the part: up and down from over and under it, outwards from beside it.
    const beside: Point = [left ? -STEP : STEP, 0];
    const up: Point = over ? [0, -STEP] : beside;
    const down: Point = over ? [0, STEP] : beside;
    const steps = push ?? { name: PartText.clear([name], up, taken), values: PartText.clear(values, down, taken) };
    return {
      name: PartText.moved(name, up, steps.name),
      values: values.map((line) => PartText.moved(line, down, steps.values)),
      push: steps,
    };
  }

  /** The line `steps` times `by` further. */
  private static moved(line: Line, [x, y]: Point, steps: number): Line {
    return { ...line, x: line.x + x * steps, y: line.y + y * steps };
  }

  /** The fewest steps `by` that leave every one of `lines` clear of `taken`; none when no number does. */
  private static clear(lines: readonly Line[], by: Point, taken: Cover): number {
    for (let steps = 0; steps <= STEPS; steps += 1) {
      const free = lines.every((line) => line.text === "" || taken.free(PartText.box(PartText.moved(line, by, steps))));
      if (free) {
        return steps;
      }
    }
    return 0;
  }

  /** Lays every part's lines, clear of pins, of grounds and labels and of the lines laid before, then moves to the left those that a wire runs over. */
  private static lay(sheet: Sheet): Map<string, Lines> {
    const { catalog, design } = sheet;
    const wires = new Cover();
    const drawn = new Cover();
    for (const [x1, y1, x2, y2] of design.wires) {
      const box: Box = [Math.min(x1, x2), Math.min(y1, y2) - 0.1, Math.max(x1, x2) + 0.1, Math.max(y1, y2) + 0.1];
      wires.add(box);
      drawn.add(box);
    }
    const marks = [
      ...design.grounds.map((ground) => sheet.groundExtent(ground)),
      ...design.labels.map((label) => sheet.labelExtent(label)),
    ];
    const pins = PartText.pins(design.components, catalog);
    const taken = PartText.pins(design.components, catalog);
    for (const box of marks) {
      drawn.add(box);
      taken.add(box);
    }
    const laid = new Map<string, Lines>();
    for (const component of design.components) {
      const lines = PartText.of(component, catalog, false, undefined, taken);
      laid.set(component.id, lines);
      PartText.boxes(lines).forEach((box) => {
        taken.add(box);
      });
    }
    for (const component of design.components) {
      drawn.add(catalog.bounds(component));
      PartText.boxes(laid.get(component.id)).forEach((box) => {
        drawn.add(box);
      });
    }
    for (const component of design.components) {
      const right = PartText.boxes(laid.get(component.id));
      const other = PartText.of(component, catalog, true, undefined, pins);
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
