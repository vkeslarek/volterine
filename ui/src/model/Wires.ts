/** The normal form of wires and the joints they make. */

import { SegmentIndex } from "./Connectivity";
import { Geometry, type Point, type Segment } from "./Geometry";

/** Half the width of the hop of a wire over another, in grid steps. */
const HOP = 0.4;

/** The straight wires of a sheet. */
export class WireSet {
  /**
   * `wires` in normal form: overlapping and touching wires on one line are united, then split wherever a point of `marks`
   * (a terminal or a label) or another wire's end joins them. Wires that only cross stay whole.
   */
  public static normal(wires: readonly Segment[], marks: readonly Point[]): Segment[] {
    const pieces = wires.filter((wire) => wire[0] !== wire[2] || wire[1] !== wire[3]);
    const runs = WireSet.united(pieces);
    const marked = new Set(marks.map((mark) => Geometry.key(mark)));
    const ends = new Set(pieces.flatMap((piece) => Geometry.ends(piece).map((end) => Geometry.key(end))));
    const candidates = [...marks, ...pieces.flatMap((piece) => Geometry.ends(piece))];
    const joints = candidates.filter((point) => {
      const key = Geometry.key(point);
      const through = runs.filter((run) => Geometry.liesOn(run, point));
      const crossed = through.some((run) => WireSet.upright(run)) && through.some((run) => !WireSet.upright(run));
      return marked.has(key) || (ends.has(key) && crossed);
    });
    return runs.flatMap((run) => WireSet.split(run, joints)).sort((left, right) => WireSet.compare(left, right));
  }

  /** How many wire ends and terminals meet at each point; three or more get a dot. */
  public static dots(wires: readonly Segment[], terminals: readonly Point[]): Point[] {
    const count = new Map<string, { point: Point; meet: number }>();
    for (const point of [...wires.flatMap((wire) => Geometry.ends(wire)), ...terminals]) {
      const key = Geometry.key(point);
      count.set(key, { point, meet: (count.get(key)?.meet ?? 0) + 1 });
    }
    return [...count.values()].filter((entry) => entry.meet >= 3).map((entry) => entry.point);
  }

  /** The terminals that nothing touches: no wire, no ground and no other terminal. */
  public static open(wires: readonly Segment[], terminals: readonly Point[], grounds: readonly Point[]): Point[] {
    const index = new SegmentIndex(wires);
    const grounded = new Set(grounds.map((ground) => Geometry.key(ground)));
    const count = new Map<string, number>();
    for (const at of terminals) {
      count.set(Geometry.key(at), (count.get(Geometry.key(at)) ?? 0) + 1);
    }
    return terminals.filter(
      (at) => count.get(Geometry.key(at)) === 1 && !grounded.has(Geometry.key(at)) && index.through(at).length === 0,
    );
  }

  /** The points where a level wire and an upright one cross without being joined: inside both. */
  public static crossings(wires: readonly Segment[]): Point[] {
    const uprights = wires.filter((wire) => WireSet.upright(wire));
    const levels = wires.filter((wire) => !WireSet.upright(wire));
    return levels.flatMap(([x1, y, x2]) =>
      uprights.filter(([x, y1, , y2]) => x > x1 && x < x2 && y > y1 && y < y2).map(([x]): Point => [x, y]),
    );
  }

  /** The stroke of a wire: a level one hops over each wire it crosses without joining. */
  public static stroke(wire: Segment, crossings: readonly Point[]): string {
    const [x1, y1, x2, y2] = wire;
    const start = `M${String(x1)} ${String(y1)}`;
    const end = `L${String(x2)} ${String(y2)}`;
    if (WireSet.upright(wire)) {
      return `${start}${end}`;
    }
    const hops = crossings
      .filter(([x, y]) => y === y1 && x > x1 && x < x2)
      .map(([x]) => x)
      .sort((left, right) => left - right)
      .map(
        (x) => `L${String(x - HOP)} ${String(y1)}A${String(HOP)} ${String(HOP)} 0 0 1 ${String(x + HOP)} ${String(y1)}`,
      );
    return `${start}${hops.join("")}${end}`;
  }

  /** Whether a wire runs up and down. */
  private static upright(wire: Segment): boolean {
    return wire[0] === wire[2];
  }

  /** The wires united where they lie on one line and overlap or touch. */
  private static united(wires: readonly Segment[]): Segment[] {
    const lines = new Map<string, { upright: boolean; line: number; spans: [number, number][] }>();
    for (const wire of wires) {
      const upright = WireSet.upright(wire);
      const line = upright ? wire[0] : wire[1];
      const [from, to] = upright ? [wire[1], wire[3]] : [wire[0], wire[2]];
      const key = `${String(upright)}:${String(line)}`;
      const found = lines.get(key) ?? { upright, line, spans: [] };
      found.spans.push([Math.min(from, to), Math.max(from, to)]);
      lines.set(key, found);
    }
    return [...lines.values()].flatMap(({ upright, line, spans }) =>
      WireSet.merged(spans).map(([from, to]): Segment => (upright ? [line, from, line, to] : [from, line, to, line])),
    );
  }

  /** Intervals of one line, merged. */
  private static merged(spans: [number, number][]): [number, number][] {
    const sorted = [...spans].sort((left, right) => left[0] - right[0]);
    const merged: [number, number][] = [];
    for (const [from, to] of sorted) {
      const last = merged.at(-1);
      if (last !== undefined && from <= last[1]) {
        last[1] = Math.max(last[1], to);
      } else {
        merged.push([from, to]);
      }
    }
    return merged;
  }

  /** `run` cut at the joints inside it. */
  private static split(run: Segment, joints: readonly Point[]): Segment[] {
    const upright = WireSet.upright(run);
    const inside = joints
      .filter((point) => Geometry.liesOn(run, point))
      .map((point) => (upright ? point[1] : point[0]));
    const [start, end] = upright ? [run[1], run[3]] : [run[0], run[2]];
    const cuts = [...new Set([start, ...inside, end])].sort((left, right) => left - right);
    return cuts.slice(1).map((to, place) => {
      const from = cuts[place] ?? to;
      return upright ? [run[0], from, run[0], to] : [from, run[1], to, run[1]];
    });
  }

  /** An order of wires that does not depend on how they were drawn. */
  private static compare(left: Segment, right: Segment): number {
    return left[0] - right[0] || left[1] - right[1] || left[2] - right[2] || left[3] - right[3];
  }
}
