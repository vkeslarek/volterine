/** Sliding one straight piece of wire sideways: its neighbours stretch, and what holds its ends stays joined to it. */

import { Connectivity } from "./Connectivity";
import { Contacts } from "./Contacts";
import type { Design } from "./Design";
import { Geometry, type Point, type Segment } from "./Geometry";
import { Keys } from "./Keys";
import { Sheet, type Edited } from "./Sheet";
import { Stretching } from "./Stretching";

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
    const pins = new Set(this.sheet.terminals().map((terminal) => Geometry.key(terminal.at)));
    const stretching = new Stretching((at) => pins.has(Geometry.key(at)));
    const others = design.wires.filter((wire) => wire.join() !== this.wire.join());
    const wires = stretching.follow(stretching.follow(others, start, this.step), end, this.step);
    const slid: Design = {
      ...design,
      wires: [...wires, moved],
      grounds: design.grounds.map((at) => this.rider(at, pins)),
      labels: design.labels.map((label) => ({ ...label, at: this.rider(label.at, pins) })),
      probes: design.probes.map((probe) =>
        probe.at === undefined ? probe : { ...probe, at: this.rider(probe.at, pins) },
      ),
    };
    const normal = this.sheet.trimmed(slid);
    if (!this.keepsNets(normal)) {
      return undefined;
    }
    return { design: normal, keys: [Keys.wire(this.piece(normal.wires, moved))] };
  }

  /** Whether every terminal and mark is joined as before, and no wire came or went. */
  private keepsNets(after: Design): boolean {
    const before = new Connectivity(this.sheet);
    const sheet = new Sheet(after, this.sheet.catalog);
    const later = new Connectivity(sheet);
    const marks = sheet.markPoints();
    const pairs: [string, string][] = [
      ...this.sheet.terminals().map((terminal): [string, string] => {
        return [before.netOfTerminal(terminal.id) ?? "", later.netOfTerminal(terminal.id) ?? ""];
      }),
      ...this.sheet
        .markPoints()
        .map((at, place): [string, string] => [before.netAt(at), later.netAt(marks[place] ?? at)]),
    ];
    // The count also catches a wire that reaches no terminal and would melt into this one.
    return later.count() === before.count() && new Contacts().areAll(pairs);
  }

  /** The wire of the normal form that holds the start of the slid piece. */
  private piece(wires: readonly Segment[], moved: Segment): Segment {
    const across = moved[1] === moved[3];
    const found = wires.find((wire) => (wire[1] === wire[3]) === across && Geometry.liesOn(wire, [moved[0], moved[1]]));
    return found ?? moved;
  }

  /** A ground, label or probe: it goes with the piece it sits on, unless a pin holds it. */
  private rider(at: Point, pins: ReadonlySet<string>): Point {
    return !pins.has(Geometry.key(at)) && Geometry.liesOn(this.wire, at) ? Geometry.add(at, this.step) : at;
  }
}
