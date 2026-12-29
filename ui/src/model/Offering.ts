/** Placing the part a fault offers: beside the terminal the fault names, its output wired to it. */

import type { Offer } from "./Answers";
import type { Component } from "./Design";
import { Geometry, type Point, type Box } from "./Geometry";
import { Keys } from "./Keys";
import { Resizing } from "./Resizing";
import { Sheet, type Edited } from "./Sheet";

/** How far to the left of the terminal the part's pin is tried, and how far up and down. */
const AWAY: readonly number[] = [2, 4, 6, 8];
const ASIDE: readonly number[] = [0, -3, 3, -6, 6];

/** The edit that takes an offer. */
export class Offering {
  /** `sheet` with the offered part wired to its terminal; nothing when no place beside it is free. */
  public static placed(sheet: Sheet, offer: Offer): Edited | undefined {
    const part = sheet.catalog.part(offer.part);
    const target = sheet.terminals().find((terminal) => terminal.id === offer.terminal);
    if (part === undefined || target === undefined) {
      return undefined;
    }
    const made = sheet.newComponent(part, [0, 0], { turn: 0, mirror: false });
    const sample = { ...made, params: { ...made.params, ...offer.params } };
    const [pin] = sheet.catalog.terminals(sample);
    if (pin === undefined) {
      return undefined;
    }
    for (const aside of ASIDE) {
      for (const away of AWAY) {
        const end: Point = [target.at[0] - away, target.at[1] + aside];
        const component = { ...sample, at: Geometry.between(pin.at, end) };
        const edited = Offering.wired(sheet, component, end, target.at);
        if (edited !== undefined) {
          return edited;
        }
      }
    }
    return undefined;
  }

  /** `component` added and wired from its pin at `from` to the point `to`, when it touches nothing else. */
  private static wired(sheet: Sheet, component: Component, from: Point, to: Point): Edited | undefined {
    const box = sheet.catalog.bounds(component);
    const taken = sheet.design.components.some((other) => Offering.overlap(box, sheet.catalog.bounds(other)));
    if (taken) {
      return undefined;
    }
    const added = new Sheet({ ...sheet.design, components: [...sheet.design.components, component] }, sheet.catalog);
    if (!Resizing.keeps(sheet, added)) {
      return undefined;
    }
    const design = added.wired(added.route(from, to, false));
    const joined = new Sheet(design, sheet.catalog);
    const pins = sheet.catalog.terminals(component).map((terminal) => terminal.id);
    const wanted = pins[0] ?? "";
    return Resizing.keeps(sheet, joined, [wanted, sheet.terminalAt(to)?.id ?? ""])
      ? { design, keys: [Keys.component(component)] }
      : undefined;
  }

  /** Whether two rectangles share room. */
  private static overlap(one: Box, other: Box): boolean {
    return one[0] < other[2] && other[0] < one[2] && one[1] < other[3] && other[1] < one[3];
  }
}
