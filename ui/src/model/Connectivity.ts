/** Which terminals, wires, labels and grounds are joined: the rules of the netlist, read at once from the drawing. */

import { Geometry, type Point, type Segment } from "./Geometry";
import type { Sheet } from "./Sheet";

/** The segments of a drawing by the line they run on, to find at once those through a point. */
export class SegmentIndex {
  /** Segments by `l<y>` for level ones and `u<x>` for upright ones. */
  private readonly lines = new Map<string, number[]>();
  /** The segments. */
  private readonly segments: readonly Segment[];

  /** An index of `segments`. */
  public constructor(segments: readonly Segment[]) {
    this.segments = segments;
    segments.forEach((segment, place) => {
      const key = segment[0] === segment[2] ? `u${String(segment[0])}` : `l${String(segment[1])}`;
      const line = this.lines.get(key);
      if (line === undefined) {
        this.lines.set(key, [place]);
      } else {
        line.push(place);
      }
    });
  }

  /** The places of the segments that `point` lies on, ends included. */
  public through(point: Point): number[] {
    const candidates = [
      ...(this.lines.get(`u${String(point[0])}`) ?? []),
      ...(this.lines.get(`l${String(point[1])}`) ?? []),
    ];
    return candidates.filter((place) => {
      const segment = this.segments[place];
      return segment !== undefined && Geometry.liesOn(segment, point);
    });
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

  /** The net at a point: of the wire it lies on, or of the terminal, label or ground there. */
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
