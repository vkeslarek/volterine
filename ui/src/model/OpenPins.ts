/**
 * What a pin with nothing on it says: by its form whether it takes a value or gives one, by its colour the type of its
 * wire. A pin whose type has no direction is an open dot.
 */

import type { Issue } from "./Answers";
import type { Terminal } from "./Catalog";
import { Geometry, type Point } from "./Geometry";
import type { Sheet } from "./Sheet";
import type { WireTypes } from "./WireTypes";

/** The mark of one open pin. */
export interface OpenPin {
  readonly id: string;
  readonly at: Point;
  /** `dot` for a pin without a direction. */
  readonly form: "in" | "out" | "dot";
  /** The degrees an arrowhead points, from the right: into the part for an input, away from it for an output. */
  readonly pointing: number;
  /** The id of its wire type. */
  readonly wireType: string;
  /** The bits its wire carries. */
  readonly width: number;
  /** What it is, in words. */
  readonly words: string;
  /** Whether a problem of the drawing is at it. */
  readonly faulty: boolean;
}

/** Reading open pins. */
export class OpenPins {
  /** The mark of `terminal`, with `faulty` when a problem is at it. */
  public static mark(terminal: Terminal, types: WireTypes, faulty = false): OpenPin {
    const { id, port, at, wireType, drives, pointing, width } = terminal;
    const type = types.of(wireType);
    const form = type?.drivers === "one" ? (drives ? "out" : "in") : "dot";
    const kind = `${(type?.title ?? wireType).toLowerCase()}${width > 1 ? ` bus of ${String(width)}` : ""}`;
    const way = form === "dot" ? "" : `, ${form === "in" ? "input" : "output"}`;
    return { id, at, form, pointing, wireType, width, words: `${port}: ${kind}${way}`, faulty };
  }

  /** The pins of the parts of `sheet` that nothing is joined to. */
  public static of(sheet: Sheet, issues: readonly Issue[] = []): OpenPin[] {
    const open = new Set(
      sheet
        .connections()
        .filter((point) => !point.joined)
        .map((point) => Geometry.key(point.at)),
    );
    const faults = new Set(issues.flatMap((issue) => (issue.at === undefined ? [] : [Geometry.key(issue.at)])));
    const types = sheet.catalog.data.wireTypes;
    return sheet
      .terminals()
      .filter((terminal) => open.has(Geometry.key(terminal.at)))
      .map((terminal) => OpenPins.mark(terminal, types, faults.has(Geometry.key(terminal.at))));
  }
}
