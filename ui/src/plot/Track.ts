/**
 * What a track of a digital signal shows over the view: stretches of one value, stretches where it changes too often to
 * be told apart, and stretches where it has none. A change within a column of pixels is never lost: the column is told
 * as changing.
 */

import type { AxisScale } from "./AxisScale";
import type { Box } from "./Picture";
import type { Trace } from "./Trace";

/** A stretch of a track, from and to as shares of the view. */
export interface Stretch {
  readonly from: number;
  readonly to: number;
  /** The value held; `NaN` where there is none; absent where it changes. */
  readonly value: number | undefined;
}

/** A track of a pane. */
export interface Track {
  readonly name: string;
  readonly bits: number;
  /** Whether nothing drives it: then it has no value anywhere. */
  readonly undriven: boolean;
  readonly colour: string;
  readonly trace: Trace | undefined;
  /** A value as it is written. */
  readonly written: (value: number) => string;
}

/** A shape of a track, in pixels of the plot. */
export interface Band {
  /** A held value of a bus as a hexagon, a filled block of changes, or a hatched stretch of no value. */
  readonly kind: "value" | "changing" | "none";
  readonly left: number;
  readonly right: number;
  readonly text: string | undefined;
}

/** The width of a letter of a band's text, about, and the room around it. */
const LETTER = 6.6;
const ROOM = 6;
/** The slant of the ends of a hexagon. */
export const SLANT = 3;

/** Reading tracks. */
export class Tracks {
  /** The stretches of `trace` in the view of `x`. */
  public static stretches(trace: Trace, x: AxisScale): Stretch[] {
    const found: Stretch[] = [];
    const take = (start: number, end: number, value: number | undefined) => {
      const [from, to] = [Math.max(0, x.share(start)), Math.min(1, x.share(end))];
      if (!(to > from)) {
        return;
      }
      const last = found.at(-1);
      if (last !== undefined && Object.is(last.value, value) && from - last.to < 1e-9) {
        found[found.length - 1] = { from: last.from, to, value };
      } else {
        found.push({ from, to, value });
      }
    };
    if (trace.kind === "samples") {
      trace.y.forEach((value, place) => {
        const at = trace.x[place] ?? Number.NaN;
        take(at, trace.x[place + 1] ?? at, value);
      });
      return found;
    }
    const { from, to, logarithmic } = trace.span;
    const count = trace.least.length;
    const edge = (place: number) => {
      const share = place / count;
      return logarithmic ? from * (to / from) ** share : from + (to - from) * share;
    };
    trace.least.forEach((least, place) => {
      const greatest = trace.greatest[place] ?? Number.NaN;
      const held = Object.is(least, greatest) ? least : undefined;
      take(edge(place), edge(place + 1), Number.isNaN(least) || Number.isNaN(greatest) ? Number.NaN : held);
    });
    return found;
  }

  /** What is drawn of `track` in `box`: of a bus its values and changes, of a bit only where it has no value. */
  public static bands(track: Track, box: Box, x: AxisScale): Band[] {
    const right = box.left + box.width;
    if (track.undriven) {
      return [{ kind: "none", left: box.left, right, text: "not driven" }];
    }
    if (track.trace === undefined) {
      return [];
    }
    return Tracks.stretches(track.trace, x).flatMap((stretch): Band[] => {
      const left = box.left + stretch.from * box.width;
      const end = box.left + stretch.to * box.width;
      const fits = (text: string) => (end - left >= text.length * LETTER + ROOM ? text : undefined);
      if (stretch.value === undefined) {
        return track.bits > 1 ? [{ kind: "changing", left, right: Math.max(end, left + 1), text: undefined }] : [];
      }
      if (Number.isNaN(stretch.value)) {
        return [{ kind: "none", left, right: end, text: fits("unknown") }];
      }
      return track.bits > 1 ? [{ kind: "value", left, right: end, text: fits(track.written(stretch.value)) }] : [];
    });
  }

  /** The corners of the hexagon of a held value from `left` to `right` between `top` and `bottom`. */
  public static hexagon({ left, right }: Band, top: number, bottom: number): [number, number][] {
    const slant = Math.min(SLANT, (right - left) / 2);
    const middle = (top + bottom) / 2;
    return [
      [left, middle],
      [left + slant, top],
      [right - slant, top],
      [right, middle],
      [right - slant, bottom],
      [left + slant, bottom],
    ];
  }

  /** The lines that hatch a stretch of no value. */
  public static hatching({ left, right }: Band, top: number, bottom: number): [number, number, number, number][] {
    const lines: [number, number, number, number][] = [];
    const height = bottom - top;
    for (let start = left - height; start < right; start += 7) {
      const from = Math.max(left, start);
      const to = Math.min(right, start + height);
      if (to > from) {
        lines.push([from, bottom - (from - start), to, bottom - (to - start)]);
      }
    }
    return lines;
  }
}
