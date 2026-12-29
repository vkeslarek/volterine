/** The converter shown on the spot where a wire was ended: which ones serve, the one in view and what is said of it. */

import { Caption } from "./Caption";
import type { Catalog } from "./Catalog";
import { Converting, type Converted } from "./Converting";
import type { Design } from "./Design";
import type { Point, Segment } from "./Geometry";
import { Reachable } from "./Reachable";
import type { Sheet } from "./Sheet";
import type { Viewport } from "./Viewport";

/** How many of a part's params say what it is. */
const SAID = 3;

/** Grid units the buttons stand over the ghost, past its name, and under it, past its value. */
const CLEAR = 1.6;
const UNDER = 1.8;

/** Pixels the buttons need above the ghost, and those kept clear over the hint line at the foot of the sheet. */
const ROOM = 44;
const FOOT = 36;

/** The ghost at a wire's end. */
export interface Offered {
  /** The drawing it was worked out for. */
  readonly over: Design;
  /** The converters that find room there, the first being the one offered first. */
  readonly choices: readonly Converted[];
  /** The one in view. */
  readonly chosen: number;
}

/** The buttons of an offer: where they stand, what they are of, and whether another converter fits. */
export interface Bar {
  readonly at: Point;
  readonly below: boolean;
  readonly title: string;
  readonly more: boolean;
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
    const choices = verdict.choices.flatMap((id) => converting.place(id, verdict.fitted?.[id]) ?? []);
    return { over: sheet.design, choices, chosen: 0 };
  }

  /** The wires the converter brings: those of the edit that the drawing has not. */
  public static laid(sheet: Sheet, converted: Converted): Segment[] {
    const present = new Set(sheet.design.wires.map((wire) => wire.join()));
    return converted.design.wires.filter((wire) => !present.has(wire.join()));
  }

  /**
   * Where the buttons of the offer go on a screen of the size `area`: over the ghost, or under it near the top of the
   * sheet, and never out of view, though the ghost is. The sides are held by the theme. Nothing without a converter in view or for an offer made for another drawing.
   */
  public static bar(sheet: Sheet, offer: Offered, viewport: Viewport, area: Point): Bar | undefined {
    const converted = Offers.current(offer);
    if (converted === undefined || offer.over !== sheet.design) {
      return undefined;
    }
    const [left, top, right, bottom] = sheet.catalog.bounds(converted.component);
    const [x, above] = viewport.screen([(left + right) / 2, top - CLEAR]);
    const below = above < ROOM;
    const wanted = below ? viewport.screen([left, bottom + UNDER])[1] : above;
    // The buttons hang under their point, or stand on it.
    const [least, most] = below ? [0, area[1] - FOOT - ROOM] : [ROOM, area[1] - FOOT];
    const y = Math.max(least, Math.min(wanted, most));
    const title = sheet.catalog.part(converted.component.part)?.title ?? "";
    return { at: [x, y], below, title, more: offer.choices.length > 1 };
  }

  /** `offer` for `design`, which differs from the drawing it was made for in the settings of the runs alone. */
  public static rebased(offer: Offered, design: Design): Offered {
    const choices = offer.choices.map((each) => ({ ...each, design: { ...each.design, run: design.run } }));
    return { ...offer, over: design, choices };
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
