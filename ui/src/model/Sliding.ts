/** Sliding one straight piece of wire sideways: its neighbours stretch, and what holds its ends stays joined to it. */

import { Connectivity } from "./Connectivity";
import { Contacts } from "./Contacts";
import type { Design } from "./Design";
import { Geometry, type Point, type Segment } from "./Geometry";
import { Keys } from "./Keys";
import { Sheet, type Edited } from "./Sheet";

/** One slide of a piece of wire. */
export class Sliding {
  /** The sheet before. */
  private readonly sheet: Sheet;
  /** The piece that slides. */
  private readonly wire: Segment;
  /** The step it takes, across it. */
  private readonly step: Point;

  /** A slide of `wire` by the part of `by` that is across it. */
  public constructor(sheet: Sheet, wire: Segment, by: Point) {
    this.sheet = sheet;
    this.wire = wire;
    this.step = wire[0] === wire[2] ? [by[0], 0] : [0, by[1]];
  }

  /** The design after the slide; nothing when it would part or join nets. */
  public apply(): Edited | undefined {
    const { design } = this.sheet;
    const [start, end] = Geometry.ends(this.wire);
    const moved = Geometry.segment(Geometry.add(start, this.step), Geometry.add(end, this.step));
    if (Geometry.same(this.step, [0, 0])) {
      return { design, keys: [Keys.wire(this.wire)] };
    }
    const others = design.wires.filter((wire) => wire.join() !== this.wire.join());
    const first = this.end(start, others);
    const second = this.end(end, first);
    const slid: Design = {
      ...design,
      wires: [...second, moved],
      labels: design.labels.map((label) => ({ ...label, at: this.rider(label.at) })),
      probes: design.probes.map((probe) => (probe.at === undefined ? probe : { ...probe, at: this.rider(probe.at) })),
    };
    const loose = this.sheet.looseEnds().flatMap((at) => [at, Geometry.add(at, this.step)]);
    const normal = this.sheet.trimmed(slid, loose);
    const after = new Connectivity(new Sheet(normal, this.sheet.catalog));
    const before = new Connectivity(this.sheet);
    // The count also catches a wire that reaches no terminal and would melt into this one.
    if (after.count() !== before.count() || !new Contacts().areAll(before, after)) {
      return undefined;
    }
    return { design: normal, keys: [Keys.wire(this.piece(normal.wires, moved))] };
  }

  /** The wire of the normal form that holds the start of the slid piece. */
  private piece(wires: readonly Segment[], moved: Segment): Segment {
    const across = moved[1] === moved[3];
    const found = wires.find((wire) => (wire[1] === wire[3]) === across && Geometry.liesOn(wire, [moved[0], moved[1]]));
    return found ?? moved;
  }

  /** A label or probe: it goes with the piece it sits on, unless a pin holds it. */
  private rider(at: Point): Point {
    const pinned = this.sheet.terminals().some((terminal) => Geometry.same(terminal.at, at));
    return !pinned && Geometry.liesOn(this.wire, at) ? Geometry.add(at, this.step) : at;
  }

  /**
   * The other wires after one end of the piece slid: a neighbour that runs across stretches to the new place; where a
   * pin, a ground, a junction or a neighbour in line holds the old place, a new piece joins it to the new one.
   */
  private end(at: Point, wires: readonly Segment[]): Segment[] {
    const to = Geometry.add(at, this.step);
    const meeting = wires.filter((wire) => Geometry.ends(wire).some((each) => Geometry.same(each, at)));
    const held =
      this.sheet.terminals().some((terminal) => Geometry.same(terminal.at, at)) ||
      this.sheet.design.grounds.some((ground) => Geometry.same(ground, at));
    const [only] = meeting;
    const along = this.wire[0] === this.wire[2];
    if (!held && meeting.length === 0) {
      return [...wires];
    }
    if (!held && meeting.length === 1 && only !== undefined && (only[0] === only[2]) !== along) {
      const [start, end] = Geometry.ends(only);
      const far = Geometry.same(start, at) ? end : start;
      const stretched = Geometry.same(far, to) ? [] : [Geometry.segment(far, to)];
      return [...wires.filter((wire) => wire !== only), ...stretched];
    }
    return [...wires, Geometry.segment(at, to)];
  }
}
