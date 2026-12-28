/** The converter shown on the spot where a wire was ended: which ones serve, the one in view and what is said of it. */

import { Caption } from "./Caption";
import type { Catalog } from "./Catalog";
import { Converting, type Converted } from "./Converting";
import type { Design } from "./Design";
import type { Point, Segment } from "./Geometry";
import { Reachable } from "./Reachable";
import type { Sheet } from "./Sheet";

/** How many of a part's params say what it is. */
const SAID = 3;

/** The ghost at a wire's end. */
export interface Offered {
  /** The drawing it was worked out for. */
  readonly over: Design;
  /** The converters that find room there, the first being the one offered first. */
  readonly choices: readonly Converted[];
  /** The one in view. */
  readonly chosen: number;
}

/** Making and reading offers. */
export class Offers {
  /**
   * What ending the wire from `from` at `to` offers: nothing when the two join by themselves or never join; with no
   * choice at all, when converters serve the pair and none finds room.
   */
  public static at(sheet: Sheet, from: Point, to: Point): Offered | undefined {
    const verdict = new Reachable(sheet, from).at(to);
    if (verdict.kind !== "converts") {
      return undefined;
    }
    const converting = new Converting(sheet, from, to);
    const choices = verdict.choices.flatMap((id) => converting.place(id) ?? []);
    return { over: sheet.design, choices, chosen: 0 };
  }

  /** The wires the converter brings: those of the edit that the drawing has not. */
  public static laid(sheet: Sheet, converted: Converted): Segment[] {
    const present = new Set(sheet.design.wires.map((wire) => wire.join()));
    return converted.design.wires.filter((wire) => !present.has(wire.join()));
  }

  /** The converter in view. */
  public static current(offer: Offered): Converted | undefined {
    return offer.choices[offer.chosen];
  }

  /** The next converter of the pair, around to the first. */
  public static next(offer: Offered): Offered {
    return { ...offer, chosen: (offer.chosen + 1) % Math.max(offer.choices.length, 1) };
  }

  /** The name and the main values of the converter in view, such as `Logic output (0 V, 5 V, 50 Ω)`. */
  public static said(catalog: Catalog, offer: Offered): string {
    const component = Offers.current(offer)?.component;
    const part = component === undefined ? undefined : catalog.part(component.part);
    if (component === undefined || part === undefined) {
      return "";
    }
    const module = catalog.module(component.model);
    const values = Object.keys(part.starts)
      .slice(0, SAID)
      .flatMap((name) => {
        const value = component.params[name];
        const unit = module?.params.find((each) => each.name === name)?.unit ?? "";
        return value === undefined ? [] : [Caption.value(value, unit)];
      });
    return values.length === 0 ? part.title : `${part.title} (${values.join(", ")})`;
  }
}
