/** The wires as paths: each runs from one place that matters to the next, whatever its corners. */

import { Geometry, type Point, type Segment } from "./Geometry";

/** A path of wires between two nodes: its points from one end to the other, corners included. */
export interface Branch {
  readonly points: readonly Point[];
  readonly segments: readonly Segment[];
}

/** One way out of a point. */
interface Exit {
  readonly segment: Segment;
  readonly to: Point;
}

/** The wires of a sheet as a graph whose nodes are pins, grounds, junctions and free ends. */
export class WireGraph {
  /** The ways out of each point. */
  private readonly exits = new Map<string, Exit[]>();
  /** Segments already walked. */
  private readonly walked = new Set<Segment>();

  /** The graph of `segments`. */
  private constructor(segments: readonly Segment[]) {
    for (const segment of segments) {
      const [start, end] = Geometry.ends(segment);
      this.leaving(start).push({ segment, to: end });
      this.leaving(end).push({ segment, to: start });
    }
  }

  /** The branches of `segments`; a point is a node when `isPin` says so, or when not exactly two wires meet there. */
  public static branches(segments: readonly Segment[], isPin: (point: Point) => boolean): Branch[] {
    const graph = new WireGraph(segments);
    const isNode = (point: Point): boolean => isPin(point) || graph.leaving(point).length !== 2;
    const ends = segments.flatMap((segment) => Geometry.ends(segment));
    const branches = ends.filter(isNode).flatMap((node) => graph.from(node, isNode));
    // What is left are loops with no node: any of their points serves as one.
    const loops = segments.flatMap((segment) => {
      const [start] = Geometry.ends(segment);
      return graph.from(start, (point) => isPin(point) || Geometry.same(point, start));
    });
    return [...branches, ...loops];
  }

  /** The exits of a point. */
  private leaving(point: Point): Exit[] {
    const key = Geometry.key(point);
    const found = this.exits.get(key) ?? [];
    this.exits.set(key, found);
    return found;
  }

  /** The branches that start at `node` and were not walked. */
  private from(node: Point, isNode: (point: Point) => boolean): Branch[] {
    const branches: Branch[] = [];
    for (const exit of this.leaving(node)) {
      if (!this.walked.has(exit.segment)) {
        branches.push(this.walk(node, exit, isNode));
      }
    }
    return branches;
  }

  /** Follows the wires from `node` through `first` to the next node. */
  private walk(node: Point, first: Exit, isNode: (point: Point) => boolean): Branch {
    const points = [node];
    const segments = [];
    let exit: Exit | undefined = first;
    while (exit !== undefined) {
      this.walked.add(exit.segment);
      segments.push(exit.segment);
      points.push(exit.to);
      exit = isNode(exit.to) ? undefined : this.leaving(exit.to).find((next) => !this.walked.has(next.segment));
    }
    return { points, segments };
  }
}
