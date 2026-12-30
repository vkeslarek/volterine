/**
 * Fills the columns of pixels of dense curves into the pixels of a pane. Lines with many turns are slow to stroke and
 * fast to fill, and a peak of one row is a column of pixels as tall as it.
 */

import type { AxisScale } from "./AxisScale";
import type { Columns } from "./Trace";

/** The pixels of a pane: one 32-bit colour each, row by row from the top, red in the low byte. */
export class Raster {
  /** The pixels; 0 is nothing drawn. */
  public readonly pixels: Uint32Array;
  /** Columns of pixels. */
  public readonly width: number;
  /** Rows of pixels. */
  public readonly height: number;

  /** The first and the last row drawn on; none while the first is past the last. */
  private first = Infinity;
  private last = -Infinity;

  /** A pane of `width` by `height` over `pixels`, which must hold them. */
  public constructor(width: number, height: number, pixels: Uint32Array = new Uint32Array(width * height)) {
    this.width = width;
    this.height = height;
    this.pixels = pixels;
  }

  /** The first row drawn on and how many rows from it hold all that is drawn; none drawn is no rows. */
  public drawn(): [number, number] {
    return this.first > this.last ? [0, 0] : [this.first, this.last - this.first + 1];
  }

  /** Empties the pane. Only the rows drawn on are written. */
  public clear(): void {
    const [first, count] = this.drawn();
    this.pixels.fill(0, first * this.width, (first + count) * this.width);
    [this.first, this.last] = [Infinity, -Infinity];
  }

  /** The least and the greatest of each column of pixels of the pane, from those of `trace` as `x` shows them. */
  private spread(trace: Columns, x: AxisScale): [Float64Array, Float64Array] {
    const least = new Float64Array(this.width).fill(Infinity);
    const greatest = new Float64Array(this.width).fill(-Infinity);
    const { from, to, logarithmic } = trace.span;
    const count = trace.least.length;
    const edge = (place: number): number => {
      const share = place / count;
      return x.share(logarithmic ? from * (to / from) ** share : from + (to - from) * share) * this.width;
    };
    let left = edge(0);
    for (let place = 0; place < count; place += 1) {
      const right = edge(place + 1);
      const low = trace.least[place] ?? Number.NaN;
      const high = trace.greatest[place] ?? Number.NaN;
      // A column narrower than a pixel, or off by rounding, still fills the pixel its middle is in.
      const first = Math.max(0, Math.round(left));
      const last = Math.min(this.width, Math.max(Math.round(right), Math.round(left) + 1));
      for (let pixel = first; pixel < last; pixel += 1) {
        least[pixel] = low < (least[pixel] ?? Infinity) ? low : (least[pixel] ?? Infinity);
        greatest[pixel] = high > (greatest[pixel] ?? -Infinity) ? high : (greatest[pixel] ?? -Infinity);
      }
      left = right;
    }
    return [least, greatest];
  }

  /**
   * Draws `trace` in `colour` as lines `thickness` pixels wide, over the axes `x` and `y`. Columns are joined to the one
   * before, so that a steep edge is whole. On a logarithmic axis what is below zero lies under its foot, as zero does.
   */
  public fill(trace: Columns, x: AxisScale, y: AxisScale, colour: number, thickness: number): void {
    const [least, greatest] = this.spread(trace, x);
    const height = this.height - 1;
    const row = (value: number): number => (y.logarithmic && value <= 0 ? Infinity : (1 - y.share(value)) * height);
    let before: [number, number] | undefined;
    for (let pixel = 0; pixel < this.width; pixel += 1) {
      let high = greatest[pixel] ?? -Infinity;
      // Zero in decibels has no place: a column of nothing else is a gap, one with other values shows those.
      let low = least[pixel] === -Infinity ? high : (least[pixel] ?? Infinity);
      if (!(low <= high) || !Number.isFinite(low) || !Number.isFinite(high)) {
        before = undefined;
        continue;
      }
      const own: [number, number] = [low, high];
      if (before !== undefined) {
        low = Math.min(low, before[1]);
        high = Math.max(high, before[0]);
      }
      before = own;
      const above = Math.round(row(high) - thickness / 2);
      const below = Math.max(above, Math.round(row(low) + thickness / 2) - 1);
      const [top, bottom] = [Math.max(0, above), Math.min(height, below)];
      if (top > bottom) {
        continue;
      }
      this.first = Math.min(this.first, top);
      this.last = Math.max(this.last, bottom);
      for (let line = top; line <= bottom; line += 1) {
        this.pixels[line * this.width + pixel] = colour;
      }
    }
  }
}
