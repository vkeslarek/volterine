/** The rows of a long table that are drawn: those in view and some around them. */

/** A stretch of rows, and the height of those above and below it. */
export class RowWindow {
  /** The height of one row, which the style holds each row to. */
  public static readonly HEIGHT = 24;
  /** The rows drawn at once, more than the box shows. */
  private static readonly SHOWN = 40;
  /** Above this many rows, only those in view are drawn. */
  private static readonly LONG = 100;

  public readonly first: number;
  public readonly end: number;
  public readonly above: number;
  public readonly below: number;

  /** The window of a table of `count` rows scrolled by `top` pixels. */
  public constructor(count: number, top: number) {
    const long = count > RowWindow.LONG;
    const place = Math.floor(top / RowWindow.HEIGHT) - 10;
    this.first = long ? Math.max(0, Math.min(place, count - RowWindow.SHOWN)) : 0;
    this.end = long ? this.first + RowWindow.SHOWN : count;
    this.above = this.first * RowWindow.HEIGHT;
    this.below = (count - this.end) * RowWindow.HEIGHT;
  }
}
