/**
 * What a track of a digital signal shows over the view: stretches of one value, stretches where it changes too often to
 * be told apart, and stretches where it has none. A change within a column of pixels is never lost: the column is told
 * as changing.
 */

import type { AxisScale } from "./AxisScale";
import type { Box } from "./Picture";
import { Levels } from "../model/Levels";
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
  /** What a bit of it holds, when it is one of a few things. */
  readonly states?: readonly string[] | undefined;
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
      const last = found.at(-1);
      if (!(to > from)) {
        // Another value held for no time is kept as a change of no width: it would be lost between its neighbours.
        if (start === end && from === to && last !== undefined && !Object.is(last.value, value)) {
          found.push({ from, to, value: undefined });
        }
        return;
      }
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

  /** `trace` as a level holds it: each row's value until the next row, in every analysis. */
  public static stepped(trace: Trace): Trace {
    if (trace.kind !== "samples") {
      return trace;
    }
    const last = trace.x.length - 1;
    const rows = Math.max(0, 2 * last + 1);
    const x = Float64Array.from({ length: rows }, (_, place) => trace.x[Math.ceil(place / 2)] ?? Number.NaN);
    const y = Float64Array.from({ length: rows }, (_, place) => trace.y[Math.floor(place / 2)] ?? Number.NaN);
    return { ...trace, x, y };
  }

  /** What is drawn of `track` in `box`: of a bus its values and changes, of a bit only where it has no value. */
  public static bands(track: Track, box: Box, x: AxisScale): Band[] {
    if (track.trace === undefined) {
      return [];
    }
    return Tracks.stretches(track.trace, x).flatMap((stretch): Band[] => {
      const left = box.left + stretch.from * box.width;
      const end = box.left + stretch.to * box.width;
      const fits = (text: string) => (end - left >= text.length * LETTER + ROOM ? text : undefined);
      const said =
        track.states === undefined || stretch.value === undefined || Number.isNaN(stretch.value)
          ? []
          : Levels.stated(stretch.value, track.bits, track.states);
      // A bit that is X is hatched; a Z is the line of its bit in the middle, or the letter in the value of a bus.
      if (said.includes("X") && stretch.value !== undefined) {
        return [{ kind: "none", left, right: end, text: fits(track.written(stretch.value)) }];
      }
      if (stretch.value === undefined) {
        return track.bits > 1 ? [{ kind: "changing", left, right: Math.max(end, left + 1), text: undefined }] : [];
      }
      if (Number.isNaN(stretch.value)) {
        return [{ kind: "none", left, right: end, text: fits("unknown") }];
      }
      const floats = said.length > 0 && said.every((state) => state === "Z");
      const text = fits(track.written(stretch.value)) ?? (floats ? fits("Z") : undefined);
      return track.bits > 1 ? [{ kind: "value", left, right: end, text }] : [];
    });
  }

  /**
   * The line of a bit of `trace` among `states`: 0 and 1 at their heights, anything else in the middle. A column of
   * pixels that changes between such a value and another fills the track.
   */
  public static line(trace: Trace, states: readonly string[]): Trace {
    const height = (value: number) => {
      const said = states[value];
      return said === undefined ? Number.NaN : said === "0" ? 0 : said === "1" ? 1 : 0.5;
    };
    if (trace.kind === "samples") {
      return { ...trace, y: trace.y.map(height) };
    }
    const held = (place: number) => Object.is(trace.least[place], trace.greatest[place]);
    const plain = (value: number) => Number.isNaN(value) || states[value] === "0" || states[value] === "1";
    const bound = (values: Float64Array, filled: number) =>
      values.map((value, place) => {
        const both = plain(trace.least[place] ?? Number.NaN) && plain(trace.greatest[place] ?? Number.NaN);
        return held(place) || both ? height(value) : filled;
      });
    return { ...trace, least: bound(trace.least, 0), greatest: bound(trace.greatest, 1) };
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
