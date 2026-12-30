/** Where a panel opens beside what opened it, inside the window. */

/** What a panel opens at: the sides of a button, or a point of a press. */
export interface Mark {
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
}

/** The corner of a panel. */
export interface Corner {
  readonly top: number;
  readonly left: number;
}

/** The panel of a mark. */
export class Opening {
  /**
   * The corner of a panel `width` by `height` at `mark` in a window `inside` wide and high. Below the mark where it fits,
   * else above, else as low as it stays inside; ending where the mark ends where it fits, else starting where it starts.
   */
  public static corner(
    mark: Mark,
    width: number,
    height: number,
    inside: { readonly width: number; readonly height: number },
  ): Corner {
    const below = mark.bottom + height <= inside.height;
    const above = mark.top - height >= 0;
    const top = below ? mark.bottom : above ? mark.top - height : Math.max(0, inside.height - height);
    const ending = mark.right - width;
    const left = ending >= 0 ? ending : Math.max(0, Math.min(mark.left, inside.width - width));
    return { top, left };
  }
}
