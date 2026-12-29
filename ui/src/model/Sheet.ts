/** A design with its catalog: what lies where, and the edits that add to it. Every edit returns a new design. */

import { type Catalog, type Part, type Terminal } from "./Catalog";
import { Connectivity, SegmentIndex } from "./Connectivity";
import type { Component, Design, Label, Measures, Probe } from "./Design";
import { Geometry, type Box, type Orientation, type Point, type Segment } from "./Geometry";
import { Identity } from "./Identity";
import { Keys, type Selection } from "./Keys";
import { Names } from "./Names";
import { Numbering } from "./Numbering";
import { Obstacles } from "./Obstacles";
import { Path } from "./Path";
import { Pruning } from "./Pruning";
import { Router } from "./Router";
import { WireSet } from "./Wires";

/** The width of a letter of the marks' text, in grid steps. */
const LETTER = 0.57;

/** A point where something ends, and whether it is joined there. */
export interface Connection {
  readonly at: Point;
  readonly joined: boolean;
}

/** Where the probe tool would lay a probe, and what it would read. */
export interface ProbeTarget {
  readonly at: Point;
  readonly measures: Measures;
}

/** A design after an edit, with what to select. */
export interface Edited {
  readonly design: Design;
  readonly keys: readonly string[];
}

/** What is read off one drawing, kept for as long as it lives. */
interface Reading {
  terminals?: readonly Terminal[];
  pieces?: readonly Segment[];
  connections?: readonly Connection[];
}

/** A sheet. */
export class Sheet {
  /** What has been read off each drawing. */
  private static readonly readings = new WeakMap<Design, Reading>();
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
  public terminals(): readonly Terminal[] {
    const reading = this.reading();
    reading.terminals ??= this.design.components.flatMap((component) => this.catalog.terminals(component));
    return reading.terminals;
  }

  /** The wires cut where a move may part them. */
  public pieces(): readonly Segment[] {
    const reading = this.reading();
    reading.pieces ??= WireSet.normal(this.design.wires, this.cuts());
    return reading.pieces;
  }

  /** What has been read off the drawing so far. */
  private reading(): Reading {
    let found = Sheet.readings.get(this.design);
    if (found === undefined) {
      found = {};
      Sheet.readings.set(this.design, found);
    }
    return found;
  }

  /** `design` with its wires in normal form: cut at terminals, not at marks, which ride on the wire. */
  public normal(design: Design): Design {
    const terminals = new Sheet(design, this.catalog).terminals().map((terminal) => terminal.at);
    return { ...design, wires: WireSet.normal(design.wires, terminals) };
  }

  /**
   * `design` in normal form without the dead ends that uniting overlapping wires made: an end where one wire stops and
   * nothing else is, which was none before the wires were put in that form.
   */
  public trimmed(design: Design): Design {
    const normal = this.normal(design);
    const pins = new Sheet(normal, this.catalog).terminals().map((terminal) => terminal.at);
    const marks = new Sheet(normal, this.catalog).markPoints();
    const held = new Set([...pins, ...marks].map((at) => Geometry.key(at)));
    const holds = (at: Point): boolean => held.has(Geometry.key(at));
    const meant = new Set(Pruning.looseEnds(design.wires, holds).map((at) => Geometry.key(at)));
    const made = Pruning.looseEnds(normal.wires, holds).filter((at) => !meant.has(Geometry.key(at)));
    return made.length === 0 ? normal : this.normal({ ...normal, wires: Pruning.stubs(normal.wires, made, holds) });
  }

  /** `design` without grounds, or labels of one name, that lie twice on one point. */
  public static distinct(design: Design): Design {
    const grounds = new Map(design.grounds.map((at) => [Geometry.key(at), at] as const));
    const labels = new Map(design.labels.map((label) => [Keys.label(label), label] as const));
    return { ...design, grounds: [...grounds.values()], labels: [...labels.values()] };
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
      id: Identity.fresh(),
      name: Names.next(part.letter, this.componentNames()),
      part: part.id,
      model,
      at,
      turn: orientation.turn,
      mirror: orientation.mirror,
      params: Numbering.numbered(part, this.catalog.startingParams(part, model), this.design.components, this.catalog),
      ...(waveform === undefined ? {} : { waveform }),
    };
  }

  /**
   * Places a component. A two-terminal part laid on a straight wire that both terminals touch takes the place of the piece
   * of wire between them. Nothing where the same part already lies the same way: two would look like one.
   */
  public place(part: Part, at: Point, orientation: Orientation): Edited | undefined {
    const twice = this.design.components.some(
      (other) =>
        other.part === part.id &&
        Geometry.same(other.at, at) &&
        other.turn === orientation.turn &&
        other.mirror === orientation.mirror,
    );
    if (twice) {
      return undefined;
    }
    const component = this.newComponent(part, at, orientation);
    const design = { ...this.design, components: [...this.design.components, component] };
    const inserted = this.inSeries(design, [component], this.design.wires);
    return { design: this.normal(inserted), keys: [Keys.component(component)] };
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
    const nets = Connectivity.of(this);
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

  /**
   * What the probe tool would read at a point of the plane: the current of the nearest terminal within `near`, else the
   * voltage of the nearest grid point of a wire or mark within `far`.
   */
  public probeTarget(world: Point, near: number, far: number): ProbeTarget | undefined {
    const terminal = this.terminalNear(world, near);
    if (terminal !== undefined) {
      return { at: terminal.at, measures: this.noCurrent(terminal.at) === undefined ? "current" : "voltage" };
    }
    const along = this.design.wires.map((wire): Point => {
      const [x1, y1, x2, y2] = wire;
      const [x, y] = Geometry.snap(world[0], world[1]);
      return [Math.min(Math.max(x, x1), x2), Math.min(Math.max(y, y1), y2)];
    });
    const voltage = Sheet.nearest([...along, ...this.marks()], world, far);
    return voltage === undefined ? undefined : { at: voltage, measures: "voltage" };
  }

  /** Why no current probe can read the terminal at `at`, when its type carries none. */
  public noCurrent(at: Point): string | undefined {
    const terminal = this.terminals().find((candidate) => Geometry.same(candidate.at, at));
    const type = this.catalog.data.wireTypes.of(terminal?.wireType);
    return type?.probe.current === false ? "No current flows in this wire: a probe reads its value." : undefined;
  }

  /** The terminal at `at`. */
  public terminalAt(at: Point): Terminal | undefined {
    return this.terminals().find((candidate) => Geometry.same(candidate.at, at));
  }

  /** The terminal nearest a point of the plane, within `reach`. */
  public terminalNear(world: Point, reach: number): Terminal | undefined {
    const terminals = this.terminals();
    const at = Sheet.nearest(
      terminals.map((terminal) => terminal.at),
      world,
      reach,
    );
    return at === undefined ? undefined : terminals.find((terminal) => Geometry.same(terminal.at, at));
  }

  /** The point of `points` nearest `world`, within `reach`. */
  private static nearest(points: readonly Point[], world: Point, reach: number): Point | undefined {
    const far = (at: Point): number => Math.hypot(at[0] - world[0], at[1] - world[1]);
    return points.reduce<Point | undefined>(
      (best, at) => (far(at) <= reach && (best === undefined || far(at) < far(best)) ? at : best),
      undefined,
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
    if (terminal !== undefined && this.noCurrent(at) === undefined) {
      probe = { id: Identity.fresh(), name, measures: "current", terminal: terminal.id };
    } else if (terminal !== undefined || onWire || onGround) {
      probe = { id: Identity.fresh(), name, measures: "voltage", at };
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

  /** Whether a probe reads the voltage of the ground net, which is always nought. */
  public isOnGround(probe: Probe): boolean {
    const nets = Connectivity.of(this);
    return probe.measures === "voltage" && probe.at !== undefined && nets.isGround(nets.netAt(probe.at));
  }

  /** The text beside a probe. */
  public probeCaption(probe: Probe): string {
    return this.isOnGround(probe) ? `${probe.name}: 0 V` : probe.name;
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
    const marked = [
      ...grounds,
      ...labels.map((label) => label.at),
      ...probes.flatMap((probe) => (probe.at === undefined ? [] : [probe.at])),
    ];
    const held = new Set([...rest, ...marked].map((at) => Geometry.key(at)));
    const others = this.design.wires.filter((wire) => !cut.includes(wire));
    // Cutting both wires of a crossing would weld them: a probe there must not.
    const kept = new Sheet({ ...this.design, components, wires: others, grounds, labels, probes }, this.catalog);
    const remaining = WireSet.normal(others, kept.cuts());
    const wires = Pruning.stubs(remaining, loose, (at) => held.has(Geometry.key(at)));
    const taken = [...cut, ...remaining.filter((wire) => !wires.includes(wire))];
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
    return Geometry.union([
      ...this.design.components.map((component) => this.catalog.bounds(component)),
      ...this.design.wires.map((wire) => Geometry.box(...Geometry.ends(wire))),
      ...this.design.grounds.map((ground) => this.groundExtent(ground)),
      ...this.design.labels.map((label) => this.labelExtent(label)),
      ...this.design.probes.flatMap((probe) => this.probeExtent(probe)),
    ]);
  }

  /** What the drawing of a ground covers. */
  public groundExtent(at: Point): Box {
    const [left, top, right, bottom] = this.catalog.symbol("ground")?.bounds ?? [-1, 0, 1, 1.6];
    return [at[0] + left, at[1] + top, at[0] + right, at[1] + bottom];
  }

  /** What the drawing of a label covers: its text, or the bar of a supply and the name over or under it. */
  public labelExtent(label: Label): Box {
    const [x, y] = label.at;
    const wide = label.name.length * LETTER;
    const supply = this.catalog.data.supplies.find((each) => each.label === label.name);
    const shape = supply === undefined ? undefined : this.catalog.symbol(supply.symbol);
    if (supply === undefined || shape === undefined) {
      return [x - 0.25, y - 1.3, x + 0.3 + wide, y + 0.25];
    }
    const [left, top, right, bottom] = shape.bounds;
    const half = Math.max(wide / 2, right);
    const below = supply.symbol === "supply-down";
    return [
      x + Math.min(left, -half),
      y + (below ? top : top - 1.3),
      x + half,
      y + (below ? bottom + 1.4 : bottom + 0.2),
    ];
  }

  /** What the drawing of a probe covers, its leader aside; nothing for a probe of a terminal that is gone. */
  public probeExtent(probe: Probe): Box[] {
    const at = this.probeAt(probe);
    if (at === undefined) {
      return [];
    }
    const [x, y] = at;
    return [[x + 0.35, y - 1.9, x + 1.9 + this.probeCaption(probe).length * LETTER, y - 0.6]];
  }

  /**
   * Where a click starts a wire, within `reach`: a terminal, a junction or a loose end, and with `marked` a ground or
   * label too, which otherwise is taken itself. A corner is none of them: it belongs to the wire.
   */
  public connectorAt(point: Point, reach = 0.5, marked = false): Point | undefined {
    const ends = this.design.wires.flatMap((wire) => Geometry.ends(wire));
    const meeting = new Map<string, number>();
    for (const end of ends) {
      meeting.set(Geometry.key(end), (meeting.get(Geometry.key(end)) ?? 0) + 1);
    }
    const marks = new Set(this.marks().map((at) => Geometry.key(at)));
    const candidates = [
      ...this.terminals().map((terminal) => terminal.at),
      ...ends.filter((end) => meeting.get(Geometry.key(end)) !== 2),
      ...(marked ? this.marks() : []),
    ].filter((at) => marked || !marks.has(Geometry.key(at)));
    return Sheet.nearest(candidates, point, reach);
  }

  /**
   * The point of the ground or supply whose symbol runs over the grid point `at`: a wire ended there is meant for it, and
   * would hang loose under the drawing.
   */
  public markDrawnOver(at: Point): Point | undefined {
    const supplies = new Set(this.catalog.data.supplies.map((supply) => supply.label));
    const inside = ([left, top, right, bottom]: Box): boolean =>
      at[0] > left && at[0] < right && at[1] > top && at[1] < bottom;
    return (
      this.design.grounds.find((ground) => inside(this.groundExtent(ground))) ??
      this.design.labels.find((label) => supplies.has(label.name) && inside(this.labelExtent(label)))?.at
    );
  }

  /** The points of the grounds and labels. */
  public marks(): Point[] {
    return [...this.design.grounds, ...this.design.labels.map((label) => label.at)];
  }

  /** The points of every mark: grounds, labels, then voltage probes, each in the order of the design. */
  public markPoints(): Point[] {
    return [...this.marks(), ...this.design.probes.flatMap((probe) => (probe.at === undefined ? [] : [probe.at]))];
  }

  /**
   * Where the wires of `design` are cut into pieces: at terminals, grounds and labels, which join what lies there, and
   * at the voltage probes, but not at one on a mere crossing, which must join nothing.
   */
  public cuts(tips: readonly Point[] = []): Point[] {
    const joining = [...this.terminals().map((terminal) => terminal.at), ...this.marks()];
    const probes = this.design.probes.flatMap((probe) => (probe.at === undefined ? [] : [probe.at]));
    return [...joining, ...[...probes, ...tips].filter((at) => !this.crosses(at))];
  }

  /** Whether two nets cross at `at`: two wires only cross there, and no terminal, ground or label joins them. */
  public isAmbiguous(at: Point): boolean {
    const joining = [...this.terminals().map((terminal) => terminal.at), ...this.marks()];
    return this.crosses(at) && !joining.some((mark) => Geometry.same(mark, at));
  }

  /** The crossings that join nothing, where the level wire is drawn hopping over the upright one. */
  public crossings(): Point[] {
    return WireSet.crossings(this.design.wires).filter((at) => this.isAmbiguous(at));
  }

  /** The points drawn with the large dot: three or more meet, or wires that cross are joined there. */
  public joints(): Point[] {
    const terminals = this.terminals().map((terminal) => terminal.at);
    const joined = WireSet.crossings(this.design.wires).filter((at) => !this.isAmbiguous(at));
    return [...WireSet.dots(this.design.wires, terminals), ...joined];
  }

  /** Whether two wires cross at `at` without either ending there. */
  private crosses(at: Point): boolean {
    const through = this.design.wires.filter((wire) => Geometry.liesOn(wire, at));
    const ends = through.some((wire) => Geometry.ends(wire).some((end) => Geometry.same(end, at)));
    return !ends && through.some((wire) => wire[0] === wire[2]) && through.some((wire) => wire[1] === wire[3]);
  }

  /** The points of the marks that `selection` holds. */
  public chosenMarks(selection: Selection): Point[] {
    return this.marksOf(selection, true);
  }

  /** The points of the marks that `selection` does not hold. */
  public stayingMarks(selection: Selection): Point[] {
    return this.marksOf(selection, false);
  }

  /** The points of the marks that are in `selection`, or are not. */
  private marksOf(selection: Selection, chosen: boolean): Point[] {
    const { grounds, labels, probes } = this.design;
    return [
      ...grounds.filter((ground) => selection.has(Keys.ground(ground)) === chosen),
      ...labels.filter((label) => selection.has(Keys.label(label)) === chosen).map((label) => label.at),
      ...probes.flatMap((probe) =>
        probe.at !== undefined && selection.has(Keys.probe(probe)) === chosen ? [probe.at] : [],
      ),
    ];
  }

  /** Every terminal, mark and free wire end, once for each point, with whether something is joined there. */
  public connections(): readonly Connection[] {
    const reading = this.reading();
    reading.connections ??= this.joined();
    return reading.connections;
  }

  /** The connections, worked out. */
  private joined(): Connection[] {
    const index = new SegmentIndex(this.design.wires);
    const count = new Map<string, number>();
    const pins = this.terminals().map((terminal) => terminal.at);
    for (const at of [...pins, ...this.marks()]) {
      count.set(Geometry.key(at), (count.get(Geometry.key(at)) ?? 0) + 1);
    }
    const probes = new Set(
      this.design.probes.flatMap((probe) => (probe.at === undefined ? [] : [Geometry.key(probe.at)])),
    );
    const ends = this.design.wires
      .flatMap((wire) => Geometry.ends(wire))
      .filter((end) => index.through(end).length < 2);
    const points = new Map([...pins, ...this.markPoints(), ...ends].map((at) => [Geometry.key(at), at] as const));
    return [...points].map(([key, at]) => {
      const met = (count.get(key) ?? 0) + index.through(at).length;
      return { at, joined: met >= 2 || (probes.has(key) && met >= 1) };
    });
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
  public elementAt(point: Point, reach = 0.4): string | undefined {
    const holds = (box: Box): boolean => Geometry.holds(box, point, 0.1);
    const probe = this.design.probes.find((candidate) => this.probeExtent(candidate).some(holds));
    if (probe !== undefined) {
      return Keys.probe(probe);
    }
    const label = this.design.labels.find((candidate) => holds(this.labelExtent(candidate)));
    if (label !== undefined) {
      return Keys.label(label);
    }
    const ground = this.design.grounds.find((candidate) => holds(this.groundExtent(candidate)));
    if (ground !== undefined) {
      return Keys.ground(ground);
    }
    const wire = this.design.wires.find((candidate) => Geometry.distance(candidate, point) <= reach);
    const component = this.design.components.find((candidate) => holds(this.catalog.bounds(candidate)));
    if (wire !== undefined && (component === undefined || Geometry.distance(wire, point) <= 0.2)) {
      return Keys.wire(wire);
    }
    return component === undefined ? undefined : Keys.component(component);
  }

  /** The elements that `box` encloses whole, as they are drawn. */
  public enclosed(box: Box): string[] {
    const inside = (point: Point): boolean => Geometry.holds(box, point);
    const whole = (extent: Box): boolean => Geometry.encloses(box, extent);
    return [
      ...this.design.components
        .filter((component) => whole(this.catalog.bounds(component)))
        .map((component) => Keys.component(component)),
      ...this.design.wires.filter((wire) => Geometry.ends(wire).every(inside)).map((wire) => Keys.wire(wire)),
      ...this.design.grounds.filter((at) => whole(this.groundExtent(at))).map((ground) => Keys.ground(ground)),
      ...this.design.labels.filter((label) => whole(this.labelExtent(label))).map((label) => Keys.label(label)),
      ...this.design.probes
        .filter((probe) => {
          const at = this.probeAt(probe);
          return at !== undefined && inside(at) && this.probeExtent(probe).every(whole);
        })
        .map((probe) => Keys.probe(probe)),
    ];
  }
}
