/** What is drawn on the sheet, as rectangles that can be asked for quickly, so that a value is written where none is. */

import type { Box } from "./Geometry";

/** The side of a square of the index, in grid steps. */
const CELL = 4;

/** One rectangle, with the net it is a wire of. */
interface Covered {
  readonly box: Box;
  readonly net: string | undefined;
}

/** The covered rectangles of a sheet. */
export class Cover {
  /** The rectangles of each square that has any. */
  private readonly cells = new Map<string, Covered[]>();

  /** Takes a rectangle; `net` for a wire. */
  public add(box: Box, net?: string): void {
    for (const key of Cover.squares(box)) {
      const held = this.cells.get(key);
      if (held === undefined) {
        this.cells.set(key, [{ box, net }]);
      } else {
        held.push({ box, net });
      }
    }
  }

  /**
   * Whether `box` covers nothing, and keeps `apart` steps from every wire that is not of the net `net`: a value near
   * another net's wire would be read as that one's.
   */
  public free(box: Box, net?: string, apart = 0): boolean {
    const wide: Box = [box[0] - apart, box[1] - apart, box[2] + apart, box[3] + apart];
    return Cover.squares(wide).every((key) =>
      (this.cells.get(key) ?? []).every(
        (held) => !Cover.overlap(held.box, held.net === undefined || held.net === net ? box : wide),
      ),
    );
  }

  /** Whether two rectangles share more than an edge. */
  private static overlap(one: Box, other: Box): boolean {
    return one[0] < other[2] && other[0] < one[2] && one[1] < other[3] && other[1] < one[3];
  }

  /** The keys of the squares that `box` touches. */
  private static squares(box: Box): string[] {
    const keys: string[] = [];
    for (let x = Math.floor(box[0] / CELL); x <= Math.floor(box[2] / CELL); x += 1) {
      for (let y = Math.floor(box[1] / CELL); y <= Math.floor(box[3] / CELL); y += 1) {
        keys.push(`${String(x)},${String(y)}`);
      }
    }
    return keys;
  }
}
