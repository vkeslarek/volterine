/**
 * Moving, turning and flipping a selection. The path of a wire is the person's: only the pieces next to what moved
 * change. A *mark* is a ground, a label or a voltage probe; an *anchor* is a terminal or a mark of what moves; a *piece*
 * is a straight wire between terminals, marks, junctions, corners and free ends.
 */

import type { Component, Design, Label, Probe } from "./Design";
import { Connectivity, Joins, SegmentIndex } from "./Connectivity";
import { Contacts } from "./Contacts";
import { Geometry, type Orientation, type Point, type Segment } from "./Geometry";
import { Intrusions, type Inlet } from "./Intrusions";
import { Keys, type Selection } from "./Keys";
import { Obstacles } from "./Obstacles";
import { Path } from "./Path";
import { Pruning } from "./Pruning";
import { Router } from "./Router";
import { Sheet, type Edited } from "./Sheet";
import { Stretching } from "./Stretching";
import { WireSet } from "./Wires";

/** A change of place: where each point goes and how a symbol's turn and mirror change. */
export interface Transform {
  /** Whether it turns or flips, so that terminals may change sides. */
  readonly reorients: boolean;
  readonly point: (at: Point) => Point;
  readonly orientation: (of: Orientation) => Orientation;
}

/** The changes of place a selection may take. */
export class Transforms {
  /** A shift by `by`. */
  public static shift(by: Point): Transform {
    return {
      reorients: false,
      point: (at) => Geometry.add(at, by),
      orientation: (of) => ({ turn: of.turn, mirror: of.mirror }),
    };
  }

  /** `quarters` quarter turns clockwise about `pivot`. */
  public static turn(pivot: Point, quarters = 1): Transform {
    return {
      reorients: true,
      point: (at) => Geometry.turned(at, quarters, pivot),
      orientation: (of) => ({ turn: (of.turn + quarters) % 4, mirror: of.mirror }),
    };
  }

  /** A flip left to right, about the upright line through `pivot`. */
  public static flipAcross(pivot: Point): Transform {
    return {
      reorients: true,
      point: (at) => Geometry.mirrored(at, pivot[0]),
      orientation: (of) => ({ turn: (4 - of.turn) % 4, mirror: !of.mirror }),
    };
  }

  /** A flip top to bottom, about the level line through `pivot`. */
  public static flipDown(pivot: Point): Transform {
    return {
      reorients: true,
      point: (at) => [at[0], 2 * pivot[1] - at[1] + 0],
      orientation: (of) => ({ turn: (6 - of.turn) % 4, mirror: !of.mirror }),
    };
  }

  /**
   * The point a selection turns about: the origin of its part nearest its middle, else the mark nearest it, so that four
   * turns or two flips give back the same drawing.
   */
  public static pivot(sheet: Sheet, selection: Selection): Point {
    const parts = sheet.design.components
      .filter((component) => selection.has(Keys.component(component)))
      .sort((left, right) => left.name.localeCompare(right.name, "en"));
    const marks = sheet.chosenMarks(selection);
    const boxes = [
      ...parts.map((component) => sheet.catalog.bounds(component)),
      ...marks.map((at) => Geometry.box(at, at)),
    ];
    const wires = sheet.design.wires
      .filter((wire) => selection.has(Keys.wire(wire)))
      .map((wire) => Geometry.box(...Geometry.ends(wire)));
    const box = Geometry.union(boxes.length === 0 ? wires : boxes) ?? [0, 0, 0, 0];
    const middle: Point = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2];
    const candidates = parts.length === 0 ? marks : parts.map((component) => component.at);
    const far = (at: Point): number => Math.round(Math.hypot(at[0] - middle[0], at[1] - middle[1]) * 1e6);
    const nearest = candidates.reduce<Point | undefined>(
      (best, at) => (best === undefined || far(at) < far(best) ? at : best),
      undefined,
    );
    return nearest ?? Geometry.snap(...middle);
  }
}

/** A terminal or mark of what moves. */
interface Anchor {
  readonly from: Point;
  readonly to: Point;
  /** Whether its axis is upright: the way its terminal points from its part. A mark's is. */
  readonly upright: boolean;
}

/** A wire to draw, from `from` to where its anchor goes. */
interface Lead {
  readonly anchor: Anchor;
  readonly from: Point;
}

/** The wires after a move, before the leads are drawn and they are put in normal form. */
interface Rewired {
  readonly wires: readonly Segment[];
  /** The pieces that neither moved nor changed. */
  readonly still: readonly Segment[];
  /** The wires still to draw. */
  readonly leads: readonly Lead[];
}

/**
 * How the pieces at the anchors follow them: `stretched` as they are; `redrawn` from their far ends; `direct` from the
 * first point past their corners that something holds.
 */
type Way = "stretched" | "redrawn" | "direct";

/** A move made one way, and what there is against it. */
interface Attempt {
  readonly edited: Edited;
  /** How many more times wires run through parts, or back along a lead, than before. */
  readonly faults: number;
  /** The length and bends of what was drawn anew. */
  readonly cost: number;
}

/** What a bend weighs against a step of wire. */
const BEND = 3;

/** The last shift worked out for a drawing. */
interface Shifted {
  readonly selection: Selection;
  readonly by: string;
  readonly edited: Edited | undefined;
}

/** What a move changes. */
export class Moving {
  /** The last shift of each drawing: a step of a drag is asked about and then drawn. */
  private static readonly last = new WeakMap<Design, Shifted>();
  /** The sheet before. */
  private readonly sheet: Sheet;
  /** What moves. */
  private readonly selection: Selection;
  /** How it moves. */
  private readonly transform: Transform;
  /** The nets before. */
  private readonly nets: Connectivity;
  /** The places of the terminals and marks that stay. */
  private readonly stayers: ReadonlySet<string>;

  /** A move of `selection` by `transform`. */
  public constructor(sheet: Sheet, selection: Selection, transform: Transform) {
    this.sheet = sheet;
    this.selection = selection;
    this.transform = transform;
    this.nets = Connectivity.of(sheet);
    const staying = sheet.design.components.filter((component) => !this.isChosen(component));
    const pins = staying.flatMap((component) => sheet.catalog.terminals(component).map((terminal) => terminal.at));
    this.stayers = new Set([...pins, ...sheet.stayingMarks(selection)].map((at) => Geometry.key(at)));
  }

  /** A shift of `selection` by `by`, worked out once for the steps of a drag that ask twice. */
  public static shifting(sheet: Sheet, selection: Selection, by: Point): Edited | undefined {
    const found = Moving.last.get(sheet.design);
    if (found?.selection === selection && found.by === Geometry.key(by)) {
      return found.edited;
    }
    const edited = new Moving(sheet, selection, Transforms.shift(by)).apply();
    Moving.last.set(sheet.design, { selection, by: Geometry.key(by), edited });
    return edited;
  }

  /**
   * The design after the move; nothing when it would part nets, or join some. A turn or flip joins none. A shift joins
   * only by an anchor laid on something, and never two terminals of one part. A voltage probe only looks: one that lands on something reads it there, and the wire that only it hung from goes.
   */
  public apply(): Edited | undefined {
    return this.looked() ?? this.chosen();
  }

  /**
   * The move where the pieces at the anchors follow them as they are, unless that runs a wire through a part: then the
   * same move with those pieces drawn again, when that is better. A turn or flip that they cannot follow at all, because
   * the terminals change sides, is drawn again too.
   */
  private chosen(): Edited | undefined {
    const stretched = this.attempt("stretched");
    if (stretched !== undefined && stretched.faults <= 0) {
      return stretched.edited;
    }
    if (!this.transform.reorients) {
      const redrawn = stretched === undefined ? undefined : this.attempt("redrawn");
      return redrawn !== undefined && stretched !== undefined && redrawn.faults < stretched.faults
        ? redrawn.edited
        : stretched?.edited;
    }
    const attempts = [stretched, this.attempt("redrawn"), this.attempt("direct")].filter((each) => each !== undefined);
    attempts.sort((left, right) => left.faults - right.faults || left.cost - right.cost);
    return attempts[0]?.edited;
  }

  /** The move when voltage probes in it land on something that stays or moved with them; else nothing. */
  private looked(): Edited | undefined {
    const moving = this.sheet.design.probes.filter((probe) => {
      return this.selection.has(Keys.probe(probe)) && probe.at !== undefined && !this.stays(probe.at);
    });
    for (let aside = moving; aside.length > 0;) {
      const keys = new Set(aside.map((probe) => Keys.probe(probe)));
      const selection = new Set([...this.selection].filter((key) => !keys.has(key)));
      const without = this.without(aside);
      const rest =
        selection.size === 0
          ? { design: without, keys: [] }
          : new Moving(new Sheet(without, this.sheet.catalog), selection, this.transform).apply();
      if (rest === undefined) {
        return undefined;
      }
      const landed = new Sheet(rest.design, this.sheet.catalog);
      const found = aside.filter((probe) => probe.at !== undefined && landed.isJoint(this.transform.point(probe.at)));
      if (found.length === aside.length) {
        const probes = this.sheet.design.probes.map((probe): Probe => {
          return keys.has(Keys.probe(probe)) && probe.at !== undefined
            ? { ...probe, at: this.transform.point(probe.at) }
            : (rest.design.probes.find((each) => each.name === probe.name) ?? probe);
        });
        return { design: { ...rest.design, probes }, keys: [...rest.keys, ...keys] };
      }
      aside = found;
    }
    return undefined;
  }

  /** Whether the transform leaves a point where it is. */
  private stays(at: Point): boolean {
    return Geometry.same(this.transform.point(at), at);
  }

  /** The design without `probes` and the wires that hang from nothing but them. */
  private without(probes: readonly Probe[]): Design {
    const names = new Set(probes.map((probe) => probe.name));
    const design = { ...this.sheet.design, probes: this.sheet.design.probes.filter((probe) => !names.has(probe.name)) };
    const left = new Sheet(design, this.sheet.catalog);
    const terminals = left.terminals().map((terminal) => terminal.at);
    const held = new Set([...terminals, ...left.markPoints()].map((at) => Geometry.key(at)));
    const tips = probes.flatMap((probe) => (probe.at === undefined ? [] : [probe.at]));
    const pieces = WireSet.normal(design.wires, left.cuts(tips));
    const wires = Pruning.stubs(pieces, tips, (at) => held.has(Geometry.key(at)));
    return wires.length === pieces.length ? design : left.normal({ ...design, wires });
  }

  /** The move with the pieces at the anchors following them `way`; nothing when the nets would not be kept. */
  private attempt(way: Way): Attempt | undefined {
    const design = this.sheet.design;
    const components = design.components.map((component) => this.component(component));
    const anchors = this.anchors(components);
    const pieces = this.sheet.pieces();
    const carried = this.carried(pieces, anchors);
    const staying = pieces.filter((piece) => !carried.has(piece));
    const moved = [...carried].map((piece) => this.shifted(piece));
    const rewired = this.rewired(staying, anchors, way);
    const drawn = this.drawn(components, [...rewired.wires, ...moved], rewired.leads, way !== "stretched");
    if (drawn === undefined) {
      return undefined;
    }
    const wires = [...rewired.wires, ...moved, ...drawn];
    const after = this.sheet.trimmed({ ...design, components, wires, ...this.marked() });
    const lain = new SegmentIndex(after.wires);
    const still = rewired.still.filter((piece) => lain.through([piece[0], piece[1]]).length > 0);
    // A turn or flip is not shown before it is made, and swaps the places of a part's own ends: it joins nothing.
    const contacts = this.transform.reorients ? new Contacts() : this.contacts(anchors, still);
    if (!contacts.areAll(this.pairs(after, still))) {
      return undefined;
    }
    const series = this.transform.reorients ? [] : this.laidInSeries(components);
    const inserted = this.sheet.inSeries(after, series, still);
    const edited = {
      design: Sheet.distinct(inserted === after ? after : this.sheet.normal(inserted)),
      keys: this.keys(inserted),
    };
    if (!this.transform.reorients && this.shorts(edited.design)) {
      return undefined;
    }
    const old = new Set(staying);
    const kept = new Set(rewired.wires);
    const added = [...rewired.wires.filter((wire) => !old.has(wire)), ...drawn];
    const gone = staying.filter((wire) => !kept.has(wire));
    const inlets = this.inlets(components, anchors);
    const bodies = new Intrusions(this.sheet.catalog, components);
    const faults =
      bodies.count(added) -
      new Intrusions(this.sheet.catalog, design.components).count(gone) +
      Intrusions.inward(added, inlets);
    const cost = added.reduce((sum, [x1, y1, x2, y2]) => sum + x2 - x1 + y2 - y1 + BEND, 0);
    return { edited, faults, cost };
  }

  /** Whether two terminals of one part that were apart share a net in `after`. */
  private shorts(after: Design): boolean {
    const later = Connectivity.of(new Sheet(after, this.sheet.catalog));
    return this.sheet.design.components.some((component) => {
      const ids = this.sheet.catalog.terminals(component).map((terminal) => terminal.id);
      return ids.some((one, place) =>
        ids
          .slice(place + 1)
          .some(
            (other) =>
              this.nets.netOfTerminal(one) !== this.nets.netOfTerminal(other) &&
              later.netOfTerminal(one) === later.netOfTerminal(other),
          ),
      );
    });
  }

  /** The terminals that moved, each with the step from it into its part. */
  private inlets(components: readonly Component[], anchors: ReadonlyMap<string, Anchor>): Inlet[] {
    const moved = new Set([...anchors.values()].map((anchor) => Geometry.key(anchor.to)));
    return components.flatMap((component) =>
      this.sheet.catalog
        .terminals(component)
        .filter((terminal) => moved.has(Geometry.key(terminal.at)))
        .map((terminal) => ({ at: terminal.at, inward: Moving.inward(component.at, terminal.at) })),
    );
  }

  /** The step from a terminal at `at` towards the middle of its part, along its lead. */
  private static inward(middle: Point, at: Point): Point {
    const [across, down] = Geometry.between(at, middle);
    return Math.abs(down) > Math.abs(across) ? [0, Math.sign(down)] : [Math.sign(across), 0];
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

  /** The anchors, one to a place: the terminals of the moving parts first, then the moving marks. */
  private anchors(components: readonly Component[]): ReadonlyMap<string, Anchor> {
    const anchors = new Map<string, Anchor>();
    const add = (from: Point, to: Point, upright: boolean): void => {
      const key = Geometry.key(from);
      if (!anchors.has(key)) {
        anchors.set(key, { from, to, upright });
      }
    };
    this.sheet.design.components.forEach((component, place) => {
      const moved = components[place];
      if (moved === undefined || !this.isChosen(component)) {
        return;
      }
      const after = this.sheet.catalog.terminals(moved);
      this.sheet.catalog.terminals(component).forEach((terminal, pin) => {
        const to = after[pin]?.at ?? terminal.at;
        const [across, down] = Geometry.between(moved.at, to);
        add(terminal.at, to, Math.abs(down) > Math.abs(across));
      });
    });
    for (const mark of this.sheet.chosenMarks(this.selection).filter((each) => !this.sheet.isAmbiguous(each))) {
      add(mark, this.transform.point(mark), true);
    }
    return anchors;
  }

  /**
   * The pieces that go with the selection as they are: the groups, cut at the anchors, that touch an anchor and nothing
   * that stays, and the selected ones that touch no terminal or mark at all.
   */
  private carried(pieces: readonly Segment[], anchors: ReadonlyMap<string, Anchor>): Set<Segment> {
    const groups = new Joins();
    pieces.forEach((piece, place) => {
      for (const end of Geometry.ends(piece)) {
        if (!anchors.has(Geometry.key(end))) {
          groups.join(`piece ${String(place)}`, Geometry.key(end));
        }
      }
    });
    const anchored = new Set<string>();
    const held = new Set<string>();
    const chosen = new Set<string>();
    const selected = this.sheet.design.wires.filter((wire) => this.selection.has(Keys.wire(wire)));
    pieces.forEach((piece, place) => {
      const group = groups.root(`piece ${String(place)}`);
      for (const end of Geometry.ends(piece)) {
        if (anchors.has(Geometry.key(end))) {
          anchored.add(group);
        }
        if (this.stayers.has(Geometry.key(end))) {
          held.add(group);
        }
      }
      if (selected.some((wire) => Geometry.ends(piece).every((end) => Geometry.liesOn(wire, end)))) {
        chosen.add(group);
      }
    });
    return new Set(
      pieces.filter((_, place) => {
        const group = groups.root(`piece ${String(place)}`);
        return !held.has(group) && (anchored.has(group) || chosen.has(group));
      }),
    );
  }

  /** A carried piece where it goes. */
  private shifted(piece: Segment): Segment {
    const [start, end] = Geometry.ends(piece);
    return Geometry.segment(this.transform.point(start), this.transform.point(end));
  }

  /** Whether an anchor is the end of one staying piece and nothing else that stays is there, so that the piece follows. */
  private stretches(staying: readonly Segment[], anchor: Anchor): Segment | undefined {
    const ending = staying.filter((piece) => Geometry.ends(piece).some((end) => Geometry.same(end, anchor.from)));
    const alone = ending.length === 1 && !this.stayers.has(Geometry.key(anchor.from));
    return alone ? ending[0] : undefined;
  }

  /**
   * The staying wires with the pieces that follow an anchor alone stretched or slid to it, or taken away to be drawn
   * again `way`; and the leads to draw: those, and one from the old place to the new for each anchor that sits on
   * something that stays.
   */
  private rewired(staying: readonly Segment[], anchors: ReadonlyMap<string, Anchor>, way: Way): Rewired {
    const isHeld = (at: Point): boolean => this.stayers.has(Geometry.key(at)) || anchors.has(Geometry.key(at));
    const stretching = new Stretching(isHeld);
    let wires: Segment[] = [...staying];
    const leads: Lead[] = [];
    for (const anchor of anchors.values()) {
      if (Geometry.same(anchor.from, anchor.to)) {
        continue;
      }
      const piece = this.stretches(staying, anchor);
      if (piece === undefined) {
        const ends = staying.some((each) => Geometry.ends(each).some((end) => Geometry.same(end, anchor.from)));
        if (ends || this.stayers.has(Geometry.key(anchor.from))) {
          leads.push({ anchor, from: anchor.from });
        }
        continue;
      }
      if (!wires.includes(piece)) {
        continue;
      }
      const others = wires.filter((wire) => wire !== piece);
      const far = Geometry.other(piece, anchor.from);
      if (way === "stretched") {
        const [byX, byY] = Geometry.between(anchor.from, anchor.to);
        const across: Point = piece[0] === piece[2] ? [byX, 0] : [0, byY];
        const start = Geometry.add(far, across);
        const followed = stretching.follow(others, far, across);
        wires = Geometry.same(start, anchor.to) ? followed : [...followed, Geometry.segment(start, anchor.to)];
        continue;
      }
      const held = way === "direct" ? Moving.pastCorners(others, far, isHeld) : undefined;
      wires = held?.wires ?? others;
      leads.push({ anchor, from: held?.from ?? far });
    }
    return { wires, still: staying.filter((piece) => wires.includes(piece)), leads };
  }

  /**
   * From `start`, the first point along `wires` that something holds, with the wires up to it taken away; nothing when
   * the way there ends on nothing.
   */
  private static pastCorners(
    wires: readonly Segment[],
    start: Point,
    isHeld: (at: Point) => boolean,
  ): { wires: Segment[]; from: Point } | undefined {
    let left = [...wires];
    let from = start;
    while (!isHeld(from)) {
      const meeting = left.filter((wire) => Geometry.ends(wire).some((end) => Geometry.same(end, from)));
      const [only] = meeting;
      if (only === undefined) {
        return undefined;
      }
      if (meeting.length > 1) {
        break;
      }
      left = left.filter((wire) => wire !== only);
      from = Geometry.other(only, from);
    }
    return { wires: left, from };
  }

  /** The new wires of `leads`; nothing when a searched one finds no way. */
  private drawn(
    components: readonly Component[],
    wires: readonly Segment[],
    leads: readonly Lead[],
    searched: boolean,
  ): Segment[] | undefined {
    if (leads.length === 0) {
      return [];
    }
    const obstacles = this.obstacles(components, wires);
    const anchors = new Map(leads.map(({ anchor }) => [Geometry.key(anchor.from), anchor] as const));
    const inward = new Map(this.inlets(components, anchors).map((each) => [Geometry.key(each.at), each.inward]));
    const drawn: Segment[] = [];
    for (const [place, { anchor, from }] of leads.entries()) {
      // A searched path keeps off every wire, its own net's too: it must not swallow a piece that stays.
      const net = searched ? `searched ${String(place)}` : this.nets.netAt(anchor.from);
      const router = new Router(obstacles, net);
      const corner: Point = anchor.upright ? [anchor.to[0], from[1]] : [from[0], anchor.to[1]];
      // A searched path is taken from the anchor, so that it does not start back along the part's lead.
      const path = searched
        ? router.route(anchor.to, from, anchor.upright, inward.get(Geometry.key(anchor.to)))
        : (router.corner(from, anchor.to, !anchor.upright) ?? [from, corner, anchor.to]);
      if (path === undefined) {
        return undefined;
      }
      for (const segment of Path.segments(path)) {
        obstacles.wire(segment, net);
        drawn.push(segment);
      }
    }
    return drawn;
  }

  /** What a lead keeps off: every pin and mark where it goes, the other wires, and the parts. */
  private obstacles(components: readonly Component[], wires: readonly Segment[]): Obstacles {
    const obstacles = new Obstacles();
    for (const component of components) {
      obstacles.body(this.sheet.catalog.bounds(component));
      for (const terminal of this.sheet.catalog.terminals(component)) {
        obstacles.pin(terminal.at, this.nets.netOfTerminal(terminal.id) ?? "");
      }
    }
    const chosen = new Set(this.sheet.chosenMarks(this.selection).map((at) => Geometry.key(at)));
    for (const at of this.sheet.markPoints()) {
      obstacles.pin(chosen.has(Geometry.key(at)) ? this.transform.point(at) : at, this.nets.netAt(at));
    }
    for (const wire of wires) {
      obstacles.wire(wire, this.nets.netAt([wire[0], wire[1]]));
    }
    return obstacles;
  }

  /** The marks of the drawing where they go: those selected move, the others hold their points. */
  private marked(): Pick<Design, "grounds" | "labels" | "probes"> {
    const { grounds, labels, probes } = this.sheet.design;
    const go = (at: Point, key: string): Point => (this.selection.has(key) ? this.transform.point(at) : at);
    return {
      grounds: grounds.map((at) => go(at, Keys.ground(at))),
      labels: labels.map((label): Label => ({ ...label, at: go(label.at, Keys.label(label)) })),
      probes: probes.map((probe): Probe => {
        return probe.at === undefined ? probe : { ...probe, at: go(probe.at, Keys.probe(probe)) };
      }),
    };
  }

  /** The nets that are to be one: an anchor laid on a terminal, mark or wire that stayed joins it. */
  private contacts(anchors: ReadonlyMap<string, Anchor>, still: readonly Segment[]): Contacts {
    const contacts = new Contacts();
    const terminals = this.sheet.terminals().filter((terminal) => this.stayers.has(Geometry.key(terminal.at)));
    const stayed = [...terminals.map((terminal) => terminal.at), ...this.sheet.stayingMarks(this.selection)];
    for (const anchor of anchors.values()) {
      const net = this.nets.netAt(anchor.from);
      for (const at of stayed.filter((each) => Geometry.same(each, anchor.to))) {
        contacts.join(net, this.nets.netAt(at));
      }
      for (const piece of still.filter((each) => Geometry.liesOn(each, anchor.to))) {
        contacts.join(net, this.nets.netAt([piece[0], piece[1]]));
      }
    }
    return contacts;
  }

  /** The net before and after of every terminal, every mark and every piece that did not change. */
  private pairs(after: Design, still: readonly Segment[]): [string, string][] {
    const later = Connectivity.of(new Sheet(after, this.sheet.catalog));
    const marks = new Sheet(after, this.sheet.catalog).markPoints();
    return [
      ...this.sheet.terminals().map((terminal): [string, string] => {
        return [this.nets.netOfTerminal(terminal.id) ?? "", later.netOfTerminal(terminal.id) ?? ""];
      }),
      ...this.sheet.markPoints().flatMap((at, place): [string, string][] => {
        return this.sheet.isAmbiguous(at) ? [] : [[this.nets.netAt(at), later.netAt(marks[place] ?? at)]];
      }),
      ...still.map((piece): [string, string] => {
        const at: Point = [piece[0], piece[1]];
        return [this.nets.netAt(at), later.netAt(at)];
      }),
    ];
  }

  /** The two-terminal parts that moved with both terminals open, which a staying wire may now run through. */
  private laidInSeries(components: readonly Component[]): Component[] {
    const open = new Set(
      this.sheet
        .connections()
        .filter((connection) => !connection.joined)
        .map((connection) => Geometry.key(connection.at)),
    );
    return components.filter((_, place) => {
      const before = this.sheet.design.components[place];
      return (
        before !== undefined &&
        this.isChosen(before) &&
        this.sheet.catalog.terminals(before).every((terminal) => open.has(Geometry.key(terminal.at)))
      );
    });
  }

  /** The keys of the selection after the move. */
  private keys(after: Design): string[] {
    const design = this.sheet.design;
    const moved = design.wires.filter((wire) => this.selection.has(Keys.wire(wire))).map((wire) => this.shifted(wire));
    const wires = after.wires.filter((wire) =>
      moved.some((each) => Geometry.ends(wire).every((end) => Geometry.liesOn(each, end))),
    );
    const marked = this.marked();
    return [
      ...design.components.filter((component) => this.isChosen(component)).map((each) => Keys.component(each)),
      ...wires.map((wire) => Keys.wire(wire)),
      ...marked.grounds
        .filter((_, place) => this.selection.has(Keys.ground(design.grounds[place] ?? [0, 0])))
        .map((at) => Keys.ground(at)),
      ...marked.labels
        .filter((_, place) => {
          const old = design.labels[place];
          return old !== undefined && this.selection.has(Keys.label(old));
        })
        .map((label) => Keys.label(label)),
      ...design.probes.filter((probe) => this.selection.has(Keys.probe(probe))).map((probe) => Keys.probe(probe)),
    ];
  }
}
