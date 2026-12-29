/** Points of the grid, how a symbol is placed on it, and the tests of where a point lies. */

/** A place in grid steps. */
export type Point = readonly [number, number];

/** A straight wire: `x1, y1, x2, y2`. */
export type Segment = readonly [number, number, number, number];

/** A rectangle: left, top, right, bottom. */
export type Box = readonly [number, number, number, number];

/** The turn and mirror of a placed symbol. */
export interface Orientation {
  readonly turn: number;
  readonly mirror: boolean;
}

/** How far into a part the name of a pin stands at most, in grid steps. */
const REACH = 2.8;

/** Geometry on the grid. */
export class Geometry {
  /**
   * The words of `strokes` that name the pin at `pin`: those that stand in line with it, a short way into `body` and off
   * its middle, where signs of the whole part stand.
   */
  public static said(
    strokes: readonly { readonly kind: string; readonly at?: Point; readonly text?: string }[],
    pin: Point,
    body: Box,
  ): string | undefined {
    const [outX, outY] = Geometry.facing(pin, body);
    const middle = outX === 0 ? (body[1] + body[3]) / 2 : (body[0] + body[2]) / 2;
    const found = strokes.flatMap((stroke) => {
      if (stroke.kind !== "text" || stroke.at === undefined || stroke.text === undefined) {
        return [];
      }
      const [x, y] = [stroke.at[0] - pin[0], stroke.at[1] - pin[1]];
      const inward = -(x * outX + y * outY);
      const aside = Math.abs(x * outY) + Math.abs(y * outX);
      const centred = Math.abs((outX === 0 ? stroke.at[1] : stroke.at[0]) - middle) < 1;
      return inward >= 0 && inward <= REACH && aside <= 0.5 && !centred ? [{ inward, text: stroke.text }] : [];
    });
    return found.toSorted((one, other) => one.inward - other.inward)[0]?.text;
  }

  /**
   * The way out of `body` at `pin`: that of the side of the body the pin stands nearest to, a side to the left or right
   * before one above or below.
   */
  public static facing([x, y]: Point, [left, top, right, bottom]: Box): Point {
    const sides: [number, Point][] = [
      [x - left, [-1, 0]],
      [right - x, [1, 0]],
      [y - top, [0, -1]],
      [bottom - y, [0, 1]],
    ];
    return sides.reduce((near, side) => (side[0] < near[0] ? side : near))[1];
  }

  /** The nearest point of the grid. */
  public static snap(x: number, y: number): Point {
    return [Math.round(x) + 0, Math.round(y) + 0];
  }

  /** Whether two points are one. */
  public static same(left: Point, right: Point): boolean {
    return left[0] === right[0] && left[1] === right[1];
  }

  /** A text that names a point, for sets and maps. */
  public static key(point: Point): string {
    return `${String(point[0])},${String(point[1])}`;
  }

  /** `point` moved by `by`. */
  public static add(point: Point, by: Point): Point {
    return [point[0] + by[0], point[1] + by[1]];
  }

  /** The step from `from` to `to`. */
  public static between(from: Point, to: Point): Point {
    return [to[0] - from[0], to[1] - from[1]];
  }

  /** `point` after `quarters` quarter turns clockwise about `pivot`; the screen's y grows downwards. */
  public static turned(point: Point, quarters: number, pivot: Point = [0, 0]): Point {
    let [x, y] = Geometry.between(pivot, point);
    for (let count = 0; count < ((quarters % 4) + 4) % 4; count += 1) {
      [x, y] = [-y, x];
    }
    return [pivot[0] + x + 0, pivot[1] + y + 0];
  }

  /** `point` mirrored left to right about the upright line at `axis`. */
  public static mirrored(point: Point, axis = 0): Point {
    return [2 * axis - point[0] + 0, point[1]];
  }

  /** A point of a symbol, placed: mirrored, turned, then moved to `at`. */
  public static placed(point: Point, orientation: Orientation, at: Point): Point {
    const mirrored = orientation.mirror ? Geometry.mirrored(point) : point;
    return Geometry.add(Geometry.turned(mirrored, orientation.turn), at);
  }

  /** The ends of a segment. */
  public static ends(segment: Segment): [Point, Point] {
    return [
      [segment[0], segment[1]],
      [segment[2], segment[3]],
    ];
  }

  /** The end of `segment` that is not `end`. */
  public static other(segment: Segment, end: Point): Point {
    const [first, second] = Geometry.ends(segment);
    return Geometry.same(first, end) ? second : first;
  }

  /** The segment from `from` to `to`, left to right or top to bottom. */
  public static segment(from: Point, to: Point): Segment {
    const forward = from[0] < to[0] || (from[0] === to[0] && from[1] <= to[1]);
    const [first, second] = forward ? [from, to] : [to, from];
    return [first[0], first[1], second[0], second[1]];
  }

  /** Whether `point` lies on `segment`, ends included. */
  public static liesOn(segment: Segment, point: Point): boolean {
    const [x1, y1, x2, y2] = segment;
    return (
      (x2 - x1) * (point[1] - y1) === (y2 - y1) * (point[0] - x1) &&
      Geometry.within(point[0], x1, x2) &&
      Geometry.within(point[1], y1, y2)
    );
  }

  /** Whether `value` is between `one` and `other`, both included. */
  private static within(value: number, one: number, other: number): boolean {
    return one < other ? value >= one && value <= other : value >= other && value <= one;
  }

  /** Whether a level or upright `segment` runs through the inside of `box`, not merely along its edge. */
  public static crosses(segment: Segment, box: Box): boolean {
    const [x1, y1, x2, y2] = segment;
    const [left, top, right, bottom] = box;
    return y1 === y2
      ? y1 > top && y1 < bottom && Math.max(x1, left) < Math.min(x2, right)
      : x1 > left && x1 < right && Math.max(y1, top) < Math.min(y2, bottom);
  }

  /** The distance from `point`, anywhere in the plane, to `segment`. */
  public static distance(segment: Segment, point: Point): number {
    const [x1, y1, x2, y2] = segment;
    const length = (x2 - x1) ** 2 + (y2 - y1) ** 2;
    const along = length === 0 ? 0 : ((point[0] - x1) * (x2 - x1) + (point[1] - y1) * (y2 - y1)) / length;
    const share = Math.min(1, Math.max(0, along));
    return Math.hypot(point[0] - x1 - share * (x2 - x1), point[1] - y1 - share * (y2 - y1));
  }

  /** The rectangle with two opposite corners. */
  public static box(one: Point, other: Point): Box {
    return [
      Math.min(one[0], other[0]),
      Math.min(one[1], other[1]),
      Math.max(one[0], other[0]),
      Math.max(one[1], other[1]),
    ];
  }

  /** The smallest rectangle that holds every one of `boxes`; nothing when there is none. */
  public static union(boxes: readonly Box[]): Box | undefined {
    if (boxes.length === 0) {
      return undefined;
    }
    return [
      Math.min(...boxes.map((box) => box[0])),
      Math.min(...boxes.map((box) => box[1])),
      Math.max(...boxes.map((box) => box[2])),
      Math.max(...boxes.map((box) => box[3])),
    ];
  }

  /** Whether `outer` holds the whole of `inner`. */
  public static encloses(outer: Box, inner: Box): boolean {
    return inner[0] >= outer[0] && inner[1] >= outer[1] && inner[2] <= outer[2] && inner[3] <= outer[3];
  }

  /** Whether `box` holds `point`, anywhere in the plane, with `margin` around. */
  public static holds(box: Box, point: Point, margin = 0): boolean {
    return (
      point[0] >= box[0] - margin &&
      point[0] <= box[2] + margin &&
      point[1] >= box[1] - margin &&
      point[1] <= box[3] + margin
    );
  }
}
