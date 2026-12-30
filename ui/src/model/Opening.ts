/** Where a panel opens beside what opened it, inside the window. */

/** The panel of a mark. */
export class Opening {
  /**
   * The top of a panel `height` high at the mark from `top` to `bottom`: below it where it fits in `window`, else above,
   * else as low as it stays inside.
   */
  public static top(mark: { readonly top: number; readonly bottom: number }, height: number, window: number): number {
    if (mark.bottom + height <= window) {
      return mark.bottom;
    }
    return mark.top - height >= 0 ? mark.top - height : Math.max(0, window - height);
  }
}
