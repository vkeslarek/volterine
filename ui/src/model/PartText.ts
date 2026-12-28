/** Where the name and the value of a placed part are written. */

import type { Catalog } from "./Catalog";
import { Caption } from "./Caption";
import type { Component } from "./Design";

/** A line of text on the sheet: its anchor point, whether it is centred on it, and the words. */
export interface Line {
  readonly x: number;
  readonly y: number;
  readonly middle: boolean;
  readonly text: string;
}

/** The lines beside a part. */
export class PartText {
  /** The name and the values of `component`: over and under one that lies across, right of one that stands. */
  public static of(component: Component, catalog: Catalog): { name: Line; values: Line[] } {
    const [left, top, right, bottom] = catalog.bounds(component);
    const middle = right - left >= bottom - top;
    const x = middle ? (left + right) / 2 : right + 0.3;
    const y = middle ? top - 0.35 : (top + bottom) / 2 - 0.15;
    return {
      name: { x, y, middle, text: component.name },
      values: Caption.lines(component, catalog).map((text, place) => ({
        x,
        y: (middle ? bottom + 1 : y + 1.1) + place * 1.1,
        middle,
        text,
      })),
    };
  }
}
