/** The path of a wire: level and upright, around the parts, never touching or running along another net. */

import { Frontier } from "./Frontier";
import { Geometry, type Box, type Point } from "./Geometry";
import type { Obstacles } from "./Obstacles";

/** The four ways a path steps: right, down, left, up. */
const WAYS: readonly Point[] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];

/** What a bend, a crossing and a step over a part cost, in steps. */
const COSTS = { bend: 3, crossing: 2, covered: 60 } as const;

/** How far around its ends a search looks, first and then. */
const MARGINS = [8, 40] as const;

/** A place reached by a search, coming one way. */
interface Reached {
  readonly point: Point;
  readonly way: number;
  readonly cost: number;
  readonly before: Reached | undefined;
}

/** Routes of one net. */
export class Router {
  /** What to keep off. */
  private readonly obstacles: Obstacles;
  /** The net of the routes. */
  private readonly net: string;

  /** A router of `net` among `obstacles`. */
  public constructor(obstacles: Obstacles, net: string) {
    this.obstacles = obstacles;
    this.net = net;
  }

  /**
   * The points of a path from `from` to `to`: one corner when that way is clean, else the cheapest way around. `upright`
   * puts the upright leg first, and the path never starts with the step `barred`. Nothing when every way would join
   * another net.
   */
  public route(from: Point, to: Point, upright = false, barred?: Point): Point[] | undefined {
    if (Geometry.same(from, to)) {
      return [from];
    }
    const clean = this.corner(from, to, upright, barred);
    if (clean !== undefined) {
      return clean;
    }
    for (const margin of MARGINS) {
      const found = this.search(from, to, Router.around(from, to, margin), barred);
      if (found !== undefined) {
        return found;
      }
    }
    return undefined;
  }

  /**
   * The path of one corner at most from `from` to `to` that crosses no part and joins nothing, `uprightFirst` preferring
   * the upright leg first; nothing when neither corner is clean.
   */
  public corner(from: Point, to: Point, uprightFirst: boolean, barred?: Point): Point[] | undefined {
    const corners: Point[] = [
      [from[0], to[1]],
      [to[0], from[1]],
    ];
    const ordered = uprightFirst ? corners : corners.reverse();
    const starts = (corner: Point): boolean => {
      const next = Geometry.same(corner, from) ? to : corner;
      return barred === undefined || !Geometry.same(Router.step(from, next), barred);
    };
    const clean = ordered
      .filter(starts)
      .map((corner) => [from, corner, to])
      .find((path) => this.isClean(path));
    return clean === undefined ? undefined : Router.simplified(clean);
  }

  /** Whether a path of one corner crosses no part and joins nothing. */
  private isClean(path: readonly Point[]): boolean {
    let [first] = path;
    const last = path.at(-1);
    if (first === undefined || last === undefined) {
      return false;
    }
    for (const [place, end] of path.slice(1).entries()) {
      const start = path[place] ?? end;
      const step = Router.step(start, end);
      for (let point = start; !Geometry.same(point, end);) {
        point = Geometry.add(point, step);
        if (!Geometry.same(point, last) && !this.isFree(point, step, Geometry.same(point, end))) {
          return false;
        }
      }
      first = end;
    }
    return true;
  }

  /** The one step that goes from `from` towards `to`. */
  private static step(from: Point, to: Point): Point {
    return [Math.sign(to[0] - from[0]), Math.sign(to[1] - from[1])];
  }

  /** Whether a path may step onto `point` going `step`, and turn there when `turning`, at no extra cost. */
  private isFree(point: Point, step: Point, turning: boolean): boolean {
    const open = turning
      ? !this.obstacles.isClosed(point, this.net)
      : this.obstacles.passes(point, this.net, step[1] === 0);
    return open && !this.obstacles.isCovered(point);
  }

  /** The cheapest way inside `bounds`, by A*. */
  private search(from: Point, to: Point, bounds: Box, barred?: Point): Point[] | undefined {
    const best = new Map<string, number>();
    const open = new Frontier<Reached>();
    open.add(0, { point: from, way: -1, cost: 0, before: undefined });
    for (let reached = open.take(); reached !== undefined; reached = open.take()) {
      if (Geometry.same(reached.point, to)) {
        return Router.path(reached);
      }
      for (const next of this.steps(reached, to, bounds)) {
        if (reached.before === undefined && barred !== undefined && Geometry.same(WAYS[next.way] ?? to, barred)) {
          continue;
        }
        const key = `${Geometry.key(next.point)},${String(next.way)}`;
        if (next.cost < (best.get(key) ?? Number.POSITIVE_INFINITY)) {
          best.set(key, next.cost);
          open.add(next.cost + Math.abs(to[0] - next.point[0]) + Math.abs(to[1] - next.point[1]), next);
        }
      }
    }
    return undefined;
  }

  /** Where a search may go from a place. */
  private steps(reached: Reached, to: Point, bounds: Box): Reached[] {
    const turnsAllowed =
      reached.way < 0 || !this.obstacles.isClosed(reached.point, this.net) || reached.before === undefined;
    return WAYS.flatMap((step, way) => {
      const turning = reached.way >= 0 && way !== reached.way;
      const backwards = reached.way >= 0 && (way + 2) % 4 === reached.way;
      const point = Geometry.add(reached.point, step);
      const arrives = Geometry.same(point, to);
      if (backwards || (turning && !turnsAllowed) || !Geometry.holds(bounds, point)) {
        return [];
      }
      if (!arrives && !this.obstacles.passes(point, this.net, step[1] === 0)) {
        return [];
      }
      const cost =
        reached.cost +
        1 +
        (turning ? COSTS.bend : 0) +
        (!arrives && this.obstacles.isCrossing(point, this.net) ? COSTS.crossing : 0) +
        (!arrives && this.obstacles.isCovered(point) ? COSTS.covered : 0);
      return [{ point, way, cost, before: reached }];
    });
  }

  /** The points of the way that reached a place, corners alone. */
  private static path(end: Reached): Point[] {
    const points: Point[] = [];
    for (let step: Reached | undefined = end; step !== undefined; step = step.before) {
      points.push(step.point);
    }
    return Router.simplified(points.reverse());
  }

  /** A path without the points it goes straight through. */
  private static simplified(points: readonly Point[]): Point[] {
    const distinct = points.filter((point, place) => !Geometry.same(point, points[place - 1] ?? [Number.NaN, 0]));
    return distinct.filter((point, place) => {
      const [before, after] = [distinct[place - 1], distinct[place + 1]];
      if (before === undefined || after === undefined) {
        return true;
      }
      return !Geometry.liesOn(Geometry.segment(before, after), point);
    });
  }

  /** The area a search looks in. */
  private static around(from: Point, to: Point, margin: number): Box {
    const box = Geometry.box(from, to);
    return [box[0] - margin, box[1] - margin, box[2] + margin, box[3] + margin];
  }
}
