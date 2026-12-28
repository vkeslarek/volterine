/** A design with its catalog: what lies where, and the edits that add to it. Every edit returns a new design. */

import { type Catalog, type Part, type Terminal } from "./Catalog";
import { Connectivity } from "./Connectivity";
import type { Component, Design, Label, Probe } from "./Design";
import { Geometry, type Box, type Orientation, type Point, type Segment } from "./Geometry";
import { Keys, type Selection } from "./Keys";
import { Names } from "./Names";
import { Obstacles } from "./Obstacles";
import { Path } from "./Path";
import { Pruning } from "./Pruning";
import { Router } from "./Router";
import { WireSet } from "./Wires";

/** A design after an edit, with what to select. */
export interface Edited {
  readonly design: Design;
  readonly keys: readonly string[];
}

/** A sheet. */
export class Sheet {
  /** The drawing. */
  public readonly design: Design;
  /** The parts. */
  public readonly catalog: Catalog;

  /** The sheet of `design`. */
  public constructor(design: Design, catalog: Catalog) {
    this.design = design;
    this.catalog = catalog;
  }

  /** Every terminal of every component. */
  public terminals(): Terminal[] {
    return this.design.components.flatMap((component) => this.catalog.terminals(component));
  }

  /** `design` with its wires in normal form. */
  public normal(design: Design): Design {
    const terminals = new Sheet(design, this.catalog).terminals().map((terminal) => terminal.at);
    const marks = [...terminals, ...design.labels.map((label) => label.at)];
    return { ...design, wires: WireSet.normal(design.wires, marks) };
  }

  /** The names of the components. */
  public componentNames(): string[] {
    return this.design.components.map((component) => component.name);
  }

  /** A component of `part` at `at`, named with the lowest free number and with the part's starting values. */
  public newComponent(part: Part, at: Point, orientation: Orientation): Component {
    const model = part.models[0] ?? "";
    const waveform = this.catalog.startingWaveform(part);
    return {
      name: Names.next(part.letter, this.componentNames()),
      part: part.id,
      model,
      at,
      turn: orientation.turn,
      mirror: orientation.mirror,
      params: this.catalog.startingParams(part, model),
      ...(waveform === undefined ? {} : { waveform }),
    };
  }

  /**
   * Places a component. A two-terminal part laid on a straight wire that both terminals touch takes the place of the piece
   * of wire between them.
   */
  public place(part: Part, at: Point, orientation: Orientation): Edited {
    const component = this.newComponent(part, at, orientation);
    const design = { ...this.design, components: [...this.design.components, component] };
    const inserted = this.inSeries(design, [component], this.design.wires);
    return { design: this.normal(inserted), keys: [Keys.component(component)] };
  }

  /**
   * `design` in normal form without the dead ends an edit made: loose ends other than those `allowed`, which are the ones
   * the drawing had, where the edit took them.
   */
  public trimmed(design: Design, allowed: readonly Point[]): Design {
    const normal = this.normal(design);
    const pins = new Sheet(normal, this.catalog).terminals().map((terminal) => terminal.at);
    const marks = [...normal.grounds, ...normal.labels.map((label) => label.at)];
    const probes = normal.probes.flatMap((probe) => (probe.at === undefined ? [] : [probe.at]));
    const held = new Set([...pins, ...marks, ...probes].map((at) => Geometry.key(at)));
    const holds = (at: Point): boolean => held.has(Geometry.key(at));
    const kept = new Set(allowed.map((at) => Geometry.key(at)));
    const made = Pruning.looseEnds(normal.wires, holds).filter((at) => !kept.has(Geometry.key(at)));
    return made.length === 0 ? normal : this.normal({ ...normal, wires: Pruning.stubs(normal.wires, made, holds) });
  }

  /** The loose ends of the drawing. */
  public looseEnds(): Point[] {
    const pins = this.terminals().map((terminal) => terminal.at);
    const held = new Set([...pins, ...this.marks()].map((at) => Geometry.key(at)));
    return Pruning.looseEnds(this.design.wires, (at) => held.has(Geometry.key(at)));
  }

  /** `design` without the wire that `wires` ran between the two terminals of each of `components`. */
  public inSeries(design: Design, components: readonly Component[], wires: readonly Segment[]): Design {
    let inserted = design;
    for (const component of components) {
      const ends = this.catalog.terminals(component).map((terminal) => terminal.at);
      const [first, second] = ends;
      if (ends.length !== 2 || first === undefined || second === undefined) {
        continue;
      }
      if (!wires.some((wire) => Geometry.liesOn(wire, first) && Geometry.liesOn(wire, second))) {
        continue;
      }
      const between = Geometry.segment(first, second).join();
      const split = this.normal(inserted);
      inserted = { ...split, wires: split.wires.filter((wire) => wire.join() !== between) };
    }
    return inserted;
  }

  /** The path of a new wire from `from` to `to`, around the parts and off other nets; `upright` leg first. */
  public route(from: Point, to: Point, upright: boolean): Segment[] {
    const nets = new Connectivity(this);
    const joined = new Set([nets.netAt(from), nets.netAt(to)]);
    const own = nets.netAt(from);
    const named = (net: string): string => (joined.has(net) ? own : net);
    const obstacles = new Obstacles();
    for (const component of this.design.components) {
      obstacles.body(this.catalog.bounds(component));
    }
    for (const at of [...this.terminals().map((terminal) => terminal.at), ...this.marks()]) {
      obstacles.pin(at, named(nets.netAt(at)));
    }
    for (const wire of this.design.wires) {
      obstacles.wire(wire, named(nets.netOfWire(wire)));
    }
    const points = new Router(obstacles, own).route(from, to, upright);
    // A click that no clean path reaches is obeyed with the plain corner, so that what it joins is seen.
    const plain: Point[] = [from, upright ? [from[0], to[1]] : [to[0], from[1]], to];
    return Path.segments(points ?? plain);
  }

  /** Adds wires. */
  public wired(wires: readonly Segment[]): Design {
    return this.normal({ ...this.design, wires: [...this.design.wires, ...wires] });
  }

  /** Adds a ground, once at a point. */
  public grounded(at: Point): Edited {
    const present = this.design.grounds.some((ground) => Geometry.same(ground, at));
    const grounds = present ? this.design.grounds : [...this.design.grounds, at];
    return { design: { ...this.design, grounds }, keys: [Keys.ground(at)] };
  }

  /** Adds a label named `name` at `at`, replacing one there. */
  public labelled(at: Point, name: string): Edited {
    const label: Label = { name, at };
    const labels = [...this.design.labels.filter((other) => !Geometry.same(other.at, at)), label];
    return { design: this.normal({ ...this.design, labels }), keys: [Keys.label(label)] };
  }

  /** The name a new label gets. */
  public nextLabel(): string {
    return Names.next(
      "net",
      this.design.labels.map((label) => label.name),
    );
  }

  /** A probe at `at`: of the current into the part on a terminal, of the voltage on a wire; nothing on empty sheet. */
  public probed(at: Point): Edited | undefined {
    const terminal = this.terminals().find((candidate) => Geometry.same(candidate.at, at));
    const onWire = this.design.wires.some((wire) => Geometry.liesOn(wire, at));
    const onGround = this.design.grounds.some((ground) => Geometry.same(ground, at));
    const name = Names.next(
      "probe",
      this.design.probes.map((probe) => probe.name),
    );
    let probe: Probe | undefined;
    if (terminal !== undefined) {
      probe = { name, measures: "current", terminal: terminal.id };
    } else if (onWire || onGround) {
      probe = { name, measures: "voltage", at };
    }
    if (probe === undefined) {
      return undefined;
    }
    return { design: { ...this.design, probes: [...this.design.probes, probe] }, keys: [Keys.probe(probe)] };
  }

  /** Where a probe is shown: its point, or its terminal's. */
  public probeAt(probe: Probe): Point | undefined {
    return probe.at ?? this.terminals().find((terminal) => terminal.id === probe.terminal)?.at;
  }

  /**
   * The design without the elements of `selection`. A removed wire cuts the connection there, and the ends that hang from
   * what was removed go with it, up to the next pin, mark or junction.
   */
  public removed(selection: Selection): Design {
    const gone = this.design.components.filter((component) => selection.has(Keys.component(component)));
    const components = this.design.components.filter((component) => !gone.includes(component));
    const names = new Set(components.map((component) => component.name));
    const grounds = this.design.grounds.filter((ground) => !selection.has(Keys.ground(ground)));
    const labels = this.design.labels.filter((label) => !selection.has(Keys.label(label)));
    const probes = this.design.probes.filter(
      (probe) =>
        !selection.has(Keys.probe(probe)) && (probe.terminal === undefined || names.has(Sheet.owner(probe.terminal))),
    );
    const cut = this.design.wires.filter((wire) => selection.has(Keys.wire(wire)));
    const loose = [
      ...gone.flatMap((component) => this.catalog.terminals(component).map((terminal) => terminal.at)),
      ...cut.flatMap((wire) => Geometry.ends(wire)),
    ];
    const rest = new Sheet({ ...this.design, components }, this.catalog).terminals().map((terminal) => terminal.at);
    const held = new Set([...rest, ...grounds, ...labels.map((label) => label.at)].map((at) => Geometry.key(at)));
    const remaining = this.design.wires.filter((wire) => !cut.includes(wire));
    const wires = Pruning.stubs(remaining, loose, (at) => held.has(Geometry.key(at)));
    const taken = this.design.wires.filter((wire) => !wires.includes(wire));
    // A label or probe in the middle of a wire that went has nothing left to name.
    const stranded = (at: Point): boolean =>
      taken.some((wire) => Geometry.liesOn(wire, at)) &&
      !wires.some((wire) => Geometry.liesOn(wire, at)) &&
      !rest.some((terminal) => Geometry.same(terminal, at)) &&
      !loose.some((point) => Geometry.same(point, at));
    return this.normal({
      ...this.design,
      components,
      wires,
      grounds,
      labels: labels.filter((label) => !stranded(label.at)),
      probes: probes.filter((probe) => probe.at === undefined || !stranded(probe.at)),
    });
  }

  /** The component of a terminal id `component.port`. */
  public static owner(terminal: string): string {
    return terminal.split(".")[0] ?? "";
  }

  /** Every key on the sheet. */
  public keys(): string[] {
    return [
      ...this.design.components.map((component) => Keys.component(component)),
      ...this.design.wires.map((wire) => Keys.wire(wire)),
      ...this.design.grounds.map((ground) => Keys.ground(ground)),
      ...this.design.labels.map((label) => Keys.label(label)),
      ...this.design.probes.map((probe) => Keys.probe(probe)),
    ];
  }

  /** The smallest rectangle around the whole drawing. */
  public bounds(): Box | undefined {
    const points: Point[] = [
      ...this.design.wires.flatMap((wire) => Geometry.ends(wire)),
      ...this.design.grounds,
      ...this.design.labels.map((label) => label.at),
    ];
    return Geometry.union([
      ...this.design.components.map((component) => this.catalog.bounds(component)),
      ...points.map((point) => Geometry.box(point, point)),
    ]);
  }

  /**
   * Where a click starts a wire, within half a grid step: a terminal, a ground or label, a junction or a loose end. A
   * corner is none of them: it belongs to the wire.
   */
  public connectorAt(point: Point): Point | undefined {
    const ends = this.design.wires.flatMap((wire) => Geometry.ends(wire));
    const meeting = new Map<string, number>();
    for (const end of ends) {
      meeting.set(Geometry.key(end), (meeting.get(Geometry.key(end)) ?? 0) + 1);
    }
    const candidates = [
      ...this.terminals().map((terminal) => terminal.at),
      ...ends.filter((end) => meeting.get(Geometry.key(end)) !== 2),
      ...this.marks(),
    ];
    return candidates.find((candidate) => Math.hypot(candidate[0] - point[0], candidate[1] - point[1]) <= 0.5);
  }

  /** The points of the grounds and labels. */
  private marks(): Point[] {
    return [...this.design.grounds, ...this.design.labels.map((label) => label.at)];
  }

  /** The places of the terminals that nothing touches, which the sheet marks by itself. */
  public openTerminals(): ReadonlySet<string> {
    const terminals = this.terminals().map((terminal) => terminal.at);
    const open = WireSet.open(this.design.wires, terminals, this.design.grounds);
    return new Set(open.map((at) => Geometry.key(at)));
  }

  /** Whether a wire that reaches `at` ends there: a terminal, a wire, a ground or a label is at the point. */
  public isJoint(at: Point): boolean {
    return (
      this.terminals().some((terminal) => Geometry.same(terminal.at, at)) ||
      this.marks().some((mark) => Geometry.same(mark, at)) ||
      this.design.wires.some((wire) => Geometry.liesOn(wire, at))
    );
  }

  /** The element under a point of the plane: probes first, then labels, grounds, wires and components. */
  public elementAt(point: Point): string | undefined {
    const near = (at: Point, within: number): boolean => Math.hypot(at[0] - point[0], at[1] - point[1]) <= within;
    const probe = this.design.probes.find((candidate) => {
      const at = this.probeAt(candidate);
      return at !== undefined && near([at[0] + 1, at[1] - 1.2], 0.9);
    });
    if (probe !== undefined) {
      return Keys.probe(probe);
    }
    const label = this.design.labels.find((candidate) => near([candidate.at[0], candidate.at[1] - 0.8], 1));
    if (label !== undefined) {
      return Keys.label(label);
    }
    const ground = this.design.grounds.find((candidate) => near([candidate[0], candidate[1] + 0.9], 0.9));
    if (ground !== undefined) {
      return Keys.ground(ground);
    }
    const wire = this.design.wires.find((candidate) => Geometry.distance(candidate, point) <= 0.4);
    const component = this.design.components.find((candidate) =>
      Geometry.holds(this.catalog.bounds(candidate), point, 0.1),
    );
    if (wire !== undefined && (component === undefined || Geometry.distance(wire, point) <= 0.2)) {
      return Keys.wire(wire);
    }
    return component === undefined ? undefined : Keys.component(component);
  }

  /** The elements that `box` encloses whole. */
  public enclosed(box: Box): string[] {
    const inside = (point: Point): boolean => Geometry.holds(box, point);
    return [
      ...this.design.components
        .filter((component) => Geometry.encloses(box, this.catalog.bounds(component)))
        .map((component) => Keys.component(component)),
      ...this.design.wires.filter((wire) => Geometry.ends(wire).every(inside)).map((wire) => Keys.wire(wire)),
      ...this.design.grounds.filter(inside).map((ground) => Keys.ground(ground)),
      ...this.design.labels.filter((label) => inside(label.at)).map((label) => Keys.label(label)),
      ...this.design.probes
        .filter((probe) => {
          const at = this.probeAt(probe);
          return at !== undefined && inside(at);
        })
        .map((probe) => Keys.probe(probe)),
    ];
  }
}
