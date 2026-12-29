/** The colour of a type as a CSS property of an element: the token is the catalog's, the colour the theme's. */

import type { WireType } from "./WireTypes";

/** A wire type's part in a style. */
export type Drawn = Pick<WireType, "line" | "linePercent" | "widePercent" | "terminalPixels">;

/** The side of a joined square terminal in grid steps: what a least size on the screen is measured against. */
const SIDE = 0.44;

/** Writing colour properties. */
export class Ink {
  /** The style of a wire or a terminal of `type`: its colour, its weight and the least size of its terminals. */
  public static wire(type: Drawn | undefined, width = 1): Readonly<Record<string, string>> {
    if (type === undefined) {
      return {};
    }
    return {
      "--wire": `var(--${type.line})`,
      "--weight": String((type.linePercent * (width > 1 ? (type.widePercent ?? 100) : 100)) / 10_000),
      "--least": String(type.terminalPixels / SIDE),
    };
  }

  /** The style that sets `property` to the colour of `token`; none without a token. */
  public static of(property: "--ink", token: string | undefined): Readonly<Record<string, string>> {
    return token === undefined ? {} : { [property]: `var(--${token})` };
  }
}
