/**
 * Moving, turning and flipping a selection. A wire is the connection of what it joins: the paths that end on something
 * that moved are drawn again, around the parts and off the other nets, and no net changes but by visible contact.
 */

import type { Component, Design, Probe } from "./Design";
import { Connectivity, Joins, SegmentIndex } from "./Connectivity";
import { Contacts } from "./Contacts";
import { Geometry, type Orientation, type Point, type Segment } from "./Geometry";
import { Keys, type Selection } from "./Keys";
import { Obstacles } from "./Obstacles";
import { Path } from "./Path";
import { Router } from "./Router";
import { Sheet, type Edited } from "./Sheet";
import { WireGraph, type Branch } from "./WireGraph";

/** A change of place: where each point goes and how a symbol's turn and mirror change. */
export interface Transform {
  readonly point: (at: Point) => Point;
  readonly orientation: (of: Orientation) => Orientation;
}

/** The changes of place a selection may take. */
export class Transforms {
  /** A shift by `by`. */
  public static shift(by: Point): Transform {
    return {
      point: (at) => Geometry.add(at, by),
      orientation: (of) => ({ turn: of.turn, mirror: of.mirror }),
    };
  }

  /** `quarters` quarter turns clockwise about `pivot`. */
  public static turn(pivot: Point, quarters = 1): Transform {
    return {
      point: (at) => Geometry.turned(at, quarters, pivot),
      orientation: (of) => ({ turn: (of.turn + quarters) % 4, mirror: of.mirror }),
    };
  }

  /** A flip left to right, about the upright line through `pivot`. */
  public static flipAcross(pivot: Point): Transform {
    return {
      point: (at) => Geometry.mirrored(at, pivot[0]),
      orientation: (of) => ({ turn: (4 - of.turn) % 4, mirror: !of.mirror }),
    };
  }

  /** A flip top to bottom, about the level line through `pivot`. */
  public static flipDown(pivot: Point): Transform {
    return {
      point: (at) => [at[0], 2 * pivot[1] - at[1] + 0],
      orientation: (of) => ({ turn: (6 - of.turn) % 4, mirror: !of.mirror }),
    };
  }

  /** The point a selection turns about: the middle of what it holds, on the grid. */
  public static pivot(sheet: Sheet, selection: Selection): Point {
    const chosen = sheet.design.components.filter((component) => selection.has(Keys.component(component)));
    const [only] = chosen;
    if (chosen.length === 1 && only !== undefined && selection.size === 1) {
      return only.at;
    }
    const boxes = [
      ...chosen.map((component) => sheet.catalog.bounds(component)),
      ...sheet.design.wires
        .filter((wire) => selection.has(Keys.wire(wire)))
        .map((wire) => Geometry.box(...Geometry.ends(wire))),
    ];
    const box = Geometry.union(boxes) ?? [0, 0, 0, 0];
    return Geometry.snap((box[0] + box[2]) / 2, (box[1] + box[3]) / 2);
  }
}

/** A path to be drawn again, from one point to another, with the marks that ride on it. */
interface Redraw {
  readonly from: Point;
  readonly to: Point;
  readonly net: string;
  readonly old: Branch | undefined;
}

/** What the wires become: kept or carried as they are, or to be drawn again. */
interface Sorted {
  readonly fixed: Segment[];
  readonly fixedNets: string[];
  readonly redraws: Redraw[];
  /** Where each mark that rides on a wire goes, by its old place. */
  readonly carried: Map<string, Point>;
}

/** What a move changes. */
export class Moving {
  /** The sheet before. */
  private readonly sheet: Sheet;
  /** What moves. */
  private readonly selection: Selection;
  /** How it moves. */
  private readonly transform: Transform;
  /** The nets before. */
  private readonly nets: Connectivity;
  /** The places of the terminals and marks that move. */
  private readonly moved: ReadonlySet<string>;
  /** The places of the terminals that stay. */
  private readonly staying: ReadonlySet<string>;

  /** A move of `selection` by `transform`. */
  public constructor(sheet: Sheet, selection: Selection, transform: Transform) {
    this.sheet = sheet;
    this.selection = selection;
    this.transform = transform;
    this.nets = new Connectivity(sheet);
    const { components, grounds, labels } = sheet.design;
    const chosen = (component: Component): boolean => selection.has(Keys.component(component));
    const pins = (of: readonly Component[]): Point[] =>
      of.flatMap((component) => sheet.catalog.terminals(component).map((terminal) => terminal.at));
    this.moved = new Set(
      [
        ...pins(components.filter(chosen)),
        ...grounds.filter((ground) => selection.has(Keys.ground(ground))),
        ...labels.filter((label) => selection.has(Keys.label(label))).map((label) => label.at),
      ].map((point) => Geometry.key(point)),
    );
    this.staying = new Set(pins(components.filter((component) => !chosen(component))).map((at) => Geometry.key(at)));
  }

  /** The design after the move; nothing when the wires cannot follow without changing a net. */
  public apply(): Edited | undefined {
    const design = this.sheet.design;
    const components = design.components.map((component) => this.component(component));
    const sorted = this.sort(components);
    const drawn = this.draw(components, sorted);
    if (drawn === undefined) {
      return undefined;
    }
    const moved = this.marked({ ...design, components, wires: drawn.wires }, drawn.carried);
    const loose = this.sheet.looseEnds().flatMap((at) => [at, this.transform.point(at)]);
    const trimmed = this.sheet.trimmed(moved, loose);
    const after = new Connectivity(new Sheet(trimmed, this.sheet.catalog));
    if (!this.contacts(moved, sorted).areAll(this.nets, after)) {
      return undefined;
    }
    const inserted = this.sheet.inSeries(
      trimmed,
      components.filter((component) => this.isChosen(component)),
      sorted.fixed,
    );
    return { design: this.sheet.normal(inserted), keys: this.keys(moved) };
  }

  /** Whether a component moves. */
  private isChosen(component: Component): boolean {
    return this.selection.has(Keys.component(component));
  }

  /** A component, moved when it is selected. */
  private component(component: Component): Component {
    if (!this.isChosen(component)) {
      return component;
    }
    const orientation = this.transform.orientation(component);
    return { ...component, at: this.transform.point(component.at), ...orientation };
  }

  /** Whether the end of a path at `point` goes with the move. */
  private goes(point: Point): boolean {
    const key = Geometry.key(point);
    return this.moved.has(key) && !this.staying.has(key);
  }

  /** Sorts the paths of the wires, and adds those between pins that touched and part. */
  private sort(components: readonly Component[]): Sorted {
    const { wires, grounds, labels } = this.sheet.design;
    const marks = new Set([...grounds, ...labels.map((label) => label.at)].map((at) => Geometry.key(at)));
    const isPin = (point: Point): boolean => {
      const key = Geometry.key(point);
      return this.moved.has(key) || this.staying.has(key);
    };
    const branches = WireGraph.branches(wires, isPin);
    const rigid = this.rigid(branches, marks);
    const sorted: Sorted = { fixed: [], fixedNets: [], redraws: [], carried: new Map() };
    const bodies = components
      .filter((component) => this.isChosen(component))
      .map((each) => this.sheet.catalog.bounds(each));
    for (const branch of branches) {
      this.place(branch, rigid(branch), bodies, sorted);
    }
    for (const terminal of this.sheet.terminals()) {
      const key = Geometry.key(terminal.at);
      if (this.moved.has(key) && this.staying.has(key)) {
        const net = this.nets.netAt(terminal.at);
        sorted.redraws.push({ from: terminal.at, to: this.transform.point(terminal.at), net, old: undefined });
      }
    }
    return sorted;
  }

  /** Which branches move whole: those of wiring that touches nothing that stays, and something that moves. */
  private rigid(branches: readonly Branch[], marks: ReadonlySet<string>): (branch: Branch) => boolean {
    const groups = new Joins();
    const ends = (branch: Branch): string[] =>
      [branch.points[0], branch.points.at(-1)].flatMap((point) => (point === undefined ? [] : [Geometry.key(point)]));
    for (const branch of branches) {
      const [first = "", second = ""] = ends(branch);
      groups.join(first, second);
    }
    const reached = new Map<string, number>();
    for (const key of branches.flatMap(ends)) {
      reached.set(key, (reached.get(key) ?? 0) + 1);
    }
    const held = new Set<string>();
    const going = new Set<string>();
    for (const branch of branches) {
      // A loose end stays where it was put, unless its own wire is among what moves.
      const chosen = branch.segments.some((segment) => this.selection.has(Keys.wire(segment)));
      for (const key of ends(branch)) {
        const loose = reached.get(key) === 1 && !chosen;
        if (this.staying.has(key) || ((marks.has(key) || loose) && !this.moved.has(key))) {
          held.add(groups.root(key));
        }
        if (this.moved.has(key)) {
          going.add(groups.root(key));
        }
      }
      if (chosen) {
        going.add(groups.root(ends(branch)[0] ?? ""));
      }
    }
    return (branch) => {
      const group = groups.root(ends(branch)[0] ?? "");
      return going.has(group) && !held.has(group);
    };
  }

  /** Sorts one branch. */
  private place(branch: Branch, rigid: boolean, bodies: readonly (readonly number[])[], sorted: Sorted): void {
    const from = branch.points[0] ?? [0, 0];
    const to = branch.points.at(-1) ?? from;
    const net = this.nets.netAt(from);
    const [starts, ends] = [this.goes(from), this.goes(to)];
    if (rigid || (starts && ends)) {
      const carried = branch.points.map((point) => this.transform.point(point));
      this.carry(branch, carried, sorted.carried);
      for (const segment of Path.segments(carried)) {
        sorted.fixed.push(segment);
        sorted.fixedNets.push(net);
      }
      return;
    }
    const covered = branch.segments.some((segment) => Moving.crosses(segment, bodies));
    if (starts || ends || covered) {
      const place = (point: Point, goes: boolean): Point => (goes ? this.transform.point(point) : point);
      sorted.redraws.push({ from: place(from, starts), to: place(to, ends), net, old: branch });
      return;
    }
    for (const segment of branch.segments) {
      sorted.fixed.push(segment);
      sorted.fixedNets.push(net);
    }
  }

  /** Whether a wire runs through the inside of one of `bodies`, past their pins. */
  private static crosses(wire: Segment, bodies: readonly (readonly number[])[]): boolean {
    const [x1, y1, x2, y2] = wire;
    return bodies.some(([left = 0, top = 0, right = 0, bottom = 0]) => {
      const across = y1 === y2;
      const within = across ? y1 > top && y1 < bottom : x1 > left && x1 < right;
      const overlap = across ? Math.min(x2, right) - Math.max(x1, left) : Math.min(y2, bottom) - Math.max(y1, top);
      return within && overlap > 0;
    });
  }

  /** Notes where the marks riding on a branch go when it becomes `points`: as far along, in proportion. */
  private carry(branch: Branch, points: readonly Point[], carried: Map<string, Point>): void {
    const { grounds, labels, probes } = this.sheet.design;
    const riders = [
      ...grounds,
      ...labels.map((label) => label.at),
      ...probes.flatMap((probe) => (probe.at === undefined ? [] : [probe.at])),
    ];
    const length = Path.length(branch.points);
    for (const rider of riders) {
      const offset = Path.offset(branch.points, rider);
      const key = Geometry.key(rider);
      if (offset !== undefined && !this.staying.has(key) && !carried.has(key)) {
        const share = length === 0 ? 0 : offset / length;
        carried.set(key, Path.at(points, share * Path.length(points)));
      }
    }
  }

  /** The wires after the move, the paths that changed drawn again, shortest first. */
  private draw(
    components: readonly Component[],
    sorted: Sorted,
  ): { wires: Segment[]; carried: Map<string, Point> } | undefined {
    const obstacles = this.obstacles(components, sorted);
    const wires = [...sorted.fixed];
    const carried = new Map(sorted.carried);
    const length = (redraw: Redraw): number =>
      Math.abs(redraw.to[0] - redraw.from[0]) + Math.abs(redraw.to[1] - redraw.from[1]);
    for (const redraw of [...sorted.redraws].sort((left, right) => length(left) - length(right))) {
      const router = new Router(obstacles, redraw.net);
      const upright = redraw.old === undefined ? false : redraw.old.points[0]?.[0] === redraw.old.points[1]?.[0];
      const points = router.route(redraw.from, redraw.to, upright);
      if (points === undefined) {
        return undefined;
      }
      for (const segment of Path.segments(points)) {
        obstacles.wire(segment, redraw.net);
        wires.push(segment);
      }
      if (redraw.old !== undefined) {
        this.carry(redraw.old, points, carried);
      }
    }
    return { wires, carried };
  }

  /** What the new paths keep off: every pin and mark where it goes, the wires that are settled, and the parts. */
  private obstacles(components: readonly Component[], sorted: Sorted): Obstacles {
    const obstacles = new Obstacles();
    const { grounds, labels } = this.sheet.design;
    for (const component of components) {
      obstacles.body(this.sheet.catalog.bounds(component));
      for (const terminal of this.sheet.catalog.terminals(component)) {
        obstacles.pin(terminal.at, this.nets.netOfTerminal(terminal.id) ?? "");
      }
    }
    for (const at of [...grounds, ...labels.map((label) => label.at)]) {
      obstacles.pin(this.markAt(at, sorted.carried, false), this.nets.netAt(at));
    }
    sorted.fixed.forEach((wire, place) => {
      obstacles.wire(wire, sorted.fixedNets[place] ?? "");
    });
    return obstacles;
  }

  /** Where a ground, label or probe goes: with the selection, with its wire, or with the pin it sits on. */
  private markAt(at: Point, carried: ReadonlyMap<string, Point>, chosen: boolean): Point {
    if (chosen) {
      return this.transform.point(at);
    }
    return carried.get(Geometry.key(at)) ?? (this.goes(at) ? this.transform.point(at) : at);
  }

  /** `design` with the marks of the drawing before at their new places. */
  private marked(design: Design, carried: ReadonlyMap<string, Point>): Design {
    const grounds = design.grounds.map((at) => this.markAt(at, carried, this.selection.has(Keys.ground(at))));
    const labels = design.labels.map((label) => ({
      ...label,
      at: this.markAt(label.at, carried, this.selection.has(Keys.label(label))),
    }));
    const probes = design.probes.map((probe): Probe => {
      if (probe.at === undefined) {
        return probe;
      }
      return { ...probe, at: this.markAt(probe.at, carried, this.selection.has(Keys.probe(probe))) };
    });
    return { ...design, grounds, labels, probes };
  }

  /** The nets this move visibly puts into contact: what moved and now lies on what stayed, or the other way round. */
  private contacts(moved: Design, sorted: Sorted): Contacts {
    const contacts = new Contacts();
    const before = this.sheet.design;
    const still = new SegmentIndex(sorted.fixed);
    const arrivals: [Point, string][] = [];
    const rest: [Point, string][] = [];
    for (const component of moved.components) {
      for (const terminal of this.sheet.catalog.terminals(component)) {
        const net = this.nets.netOfTerminal(terminal.id) ?? "";
        (this.isChosen(component) ? arrivals : rest).push([terminal.at, net]);
      }
    }
    const marks = [
      ...before.grounds.map((at, place) => [at, moved.grounds[place] ?? at] as const),
      ...before.labels.map((label, place) => [label.at, moved.labels[place]?.at ?? label.at] as const),
    ];
    for (const [from, to] of marks) {
      (Geometry.same(from, to) ? rest : arrivals).push([to, this.nets.netAt(from)]);
    }
    const resting = new Map(rest.map(([at, net]) => [Geometry.key(at), net] as const));
    for (const [at, net] of arrivals) {
      const met = resting.get(Geometry.key(at));
      if (met !== undefined) {
        contacts.join(net, met);
      }
      for (const place of still.through(at)) {
        contacts.join(net, sorted.fixedNets[place] ?? net);
      }
    }
    for (const [at, net] of rest) {
      for (const place of still.through(at)) {
        contacts.join(net, sorted.fixedNets[place] ?? net);
      }
    }
    return contacts;
  }

  /** The keys of the selection after the move. */
  private keys(moved: Design): string[] {
    const design = this.sheet.design;
    const wires = design.wires
      .filter((wire) => this.selection.has(Keys.wire(wire)))
      .map((wire) => {
        const [start, end] = Geometry.ends(wire);
        return Keys.wire(Geometry.segment(this.transform.point(start), this.transform.point(end)));
      });
    return [
      ...moved.components.filter((component) => this.isChosen(component)).map((each) => Keys.component(each)),
      ...wires,
      ...moved.grounds.flatMap((ground, place) => {
        const old = design.grounds[place];
        return old !== undefined && this.selection.has(Keys.ground(old)) ? [Keys.ground(ground)] : [];
      }),
      ...moved.labels.flatMap((label, place) => {
        const old = design.labels[place];
        return old !== undefined && this.selection.has(Keys.label(old)) ? [Keys.label(label)] : [];
      }),
      ...design.probes.filter((probe) => this.selection.has(Keys.probe(probe))).map((probe) => Keys.probe(probe)),
    ];
  }
}
