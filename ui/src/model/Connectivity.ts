/** Which terminals, wires, labels and grounds are joined: the rules of the netlist, read at once from the drawing. */

import { Geometry, type Point, type Segment } from "./Geometry";
import type { Sheet } from "./Sheet";

/** The segments of a drawing by the line they run on, to find at once those through a point. */
export class SegmentIndex {
  /** The upright segments by their `x`, the others by their `y`. */
  private readonly uprights = new Map<number, number[]>();
  private readonly levels = new Map<number, number[]>();
  /** The segments. */
  private readonly segments: readonly Segment[];
  /** The length of the longest one. */
  private longest: number;

  /** An index of `segments`. */
  public constructor(segments: readonly Segment[]) {
    this.segments = segments;
    this.longest = 0;
    segments.forEach((segment, place) => {
      const upright = segment[0] === segment[2];
      const lines = upright ? this.uprights : this.levels;
      const at = upright ? segment[0] : segment[1];
      this.longest = Math.max(this.longest, Math.abs(segment[2] - segment[0]) + Math.abs(segment[3] - segment[1]));
      const line = lines.get(at);
      if (line === undefined) {
        lines.set(at, [place]);
      } else {
        line.push(place);
      }
    });
    for (const [lines, axis] of [
      [this.uprights, 1],
      [this.levels, 0],
    ] as const) {
      for (const line of lines.values()) {
        line.sort((left, right) => this.start(left, axis) - this.start(right, axis));
      }
    }
  }

  /** Where the segment at `place` begins along an axis. */
  private start(place: number, axis: 0 | 1): number {
    const segment = this.segments[place];
    return segment === undefined ? 0 : Math.min(segment[axis], segment[axis === 0 ? 2 : 3]);
  }

  /** The places of the segments that `point` lies on, ends included. */
  public through(point: Point): number[] {
    const found: number[] = [];
    this.collect(this.uprights.get(point[0]), point, 1, found);
    this.collect(this.levels.get(point[1]), point, 0, found);
    return found;
  }

  /** Adds to `found` the places of one line, sorted by where they begin, whose segments hold `point`. */
  private collect(line: readonly number[] | undefined, point: Point, axis: 0 | 1, found: number[]): void {
    if (line === undefined) {
      return;
    }
    // Only a segment that begins within the longest length before the point can reach it.
    let [low, high] = [0, line.length];
    while (low < high) {
      const middle = (low + high) >> 1;
      if (this.start(line[middle] ?? 0, axis) < point[axis] - this.longest) {
        low = middle + 1;
      } else {
        high = middle;
      }
    }
    for (let next = low; next < line.length; next += 1) {
      const place = line[next] ?? 0;
      if (this.start(place, axis) > point[axis]) {
        return;
      }
      const segment = this.segments[place];
      if (segment !== undefined && Geometry.liesOn(segment, point)) {
        found.push(place);
      }
    }
  }
}

/** Sets of names that are joined. */
export class Joins {
  /** The parent of each name that has one. */
  private readonly parents = new Map<string, string>();

  /** The representative of the set of `name`. */
  public root(name: string): string {
    let found = name;
    let parent = this.parents.get(found);
    while (parent !== undefined) {
      const next = this.parents.get(parent);
      if (next !== undefined) {
        this.parents.set(found, next);
      }
      found = parent;
      parent = this.parents.get(found);
    }
    return found;
  }

  /** Joins two sets. */
  public join(left: string, right: string): void {
    const [one, other] = [this.root(left), this.root(right)];
    if (one !== other) {
      this.parents.set(one, other);
    }
  }
}

/** The nets of a drawing as sets of points. A net is named by one of its points. */
export class Connectivity {
  /** The joined points. */
  private readonly joins: Joins;
  /** The segments, by line. */
  private readonly index: SegmentIndex;
  /** The segments. */
  private readonly wires: readonly Segment[];
  /** The net of each terminal. */
  private readonly terminals: ReadonlyMap<string, string>;
  /** The nets that hold a ground. */
  private readonly grounded: ReadonlySet<string>;

  /** The nets of each drawing already read, by its wires' design. */
  private static readonly read = new WeakMap<Sheet["design"], Connectivity>();

  /** The nets of `sheet`, read once for each drawing. */
  public static of(sheet: Sheet): Connectivity {
    let found = Connectivity.read.get(sheet.design);
    if (found === undefined) {
      found = new Connectivity(sheet);
      Connectivity.read.set(sheet.design, found);
    }
    return found;
  }

  /** The nets of `sheet`: a wire joins every point on it, labels of one name are one net, and so are all grounds. */
  public constructor(sheet: Sheet) {
    const { design } = sheet;
    this.wires = design.wires;
    this.index = new SegmentIndex(design.wires);
    this.joins = new Joins();
    const terminals = sheet.terminals();
    const points = [
      ...terminals.map((terminal) => terminal.at),
      ...design.labels.map((label) => label.at),
      ...design.grounds,
      ...design.wires.flatMap((wire) => Geometry.ends(wire)),
    ];
    for (const point of points) {
      for (const place of this.index.through(point)) {
        this.joins.join(Geometry.key(point), this.startOf(place));
      }
    }
    for (const label of design.labels) {
      this.joins.join(Geometry.key(label.at), `label ${label.name}`);
    }
    for (const ground of design.grounds) {
      this.joins.join(Geometry.key(ground), "ground");
    }
    this.terminals = new Map(
      terminals.map((terminal) => [terminal.id, this.joins.root(Geometry.key(terminal.at))] as const),
    );
    this.grounded = new Set(design.grounds.length > 0 ? [this.joins.root("ground")] : []);
  }

  /** The key of the start of the segment at `place`. */
  private startOf(place: number): string {
    const wire = this.wires[place] ?? [0, 0, 0, 0];
    return Geometry.key([wire[0], wire[1]]);
  }

  /**
   * The net at a point: of the wire it lies on, on a crossing the upright one, or of the terminal, label or ground there
   * (SE-15). The core's `Netlist::looked_at` is its twin.
   */
  public netAt(point: Point): string {
    const [place] = this.index.through(point);
    return this.joins.root(place === undefined ? Geometry.key(point) : this.startOf(place));
  }

  /** The net of a wire. */
  public netOfWire(wire: Segment): string {
    return this.joins.root(Geometry.key([wire[0], wire[1]]));
  }

  /** The net of a terminal `component.port`. */
  public netOfTerminal(id: string): string | undefined {
    return this.terminals.get(id);
  }

  /** Every terminal and its net. */
  public terminalNets(): ReadonlyMap<string, string> {
    return this.terminals;
  }

  /** The net of the labels named `name`. */
  public netOfName(name: string): string {
    return this.joins.root(`label ${name}`);
  }

  /** The net of the grounds. */
  public groundNet(): string {
    return this.joins.root("ground");
  }

  /** Whether a net is ground. */
  public isGround(net: string): boolean {
    return this.grounded.has(net);
  }

  /** How many nets the wires and terminals make. */
  public count(): number {
    return new Set([...this.wires.map((wire) => this.netOfWire(wire)), ...this.terminals.values()]).size;
  }

  /** The wires of a net. */
  public wiresOf(net: string): Segment[] {
    return this.wires.filter((wire) => this.netOfWire(wire) === net);
  }

  /** The terminals of a net. */
  public terminalsOf(net: string): string[] {
    return [...this.terminals].filter(([, found]) => found === net).map(([id]) => id);
  }
}
