/**
 * Moving, turning and flipping a selection. The path of a wire is the person's: only the pieces next to what moved
 * change. A *mark* is a ground, a label or a voltage probe; an *anchor* is a terminal or a mark of what moves; a *piece*
 * is a straight wire between terminals, marks, junctions, corners and free ends.
 */

import type { Component, Design, Label, Probe } from "./Design";
import { Connectivity, Joins } from "./Connectivity";
import { Contacts } from "./Contacts";
import { Geometry, type Orientation, type Point, type Segment } from "./Geometry";
import { Keys, type Selection } from "./Keys";
import { Obstacles } from "./Obstacles";
import { Path } from "./Path";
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

/** The wires after a move, before they are put in normal form. */
interface Rewired {
  readonly wires: readonly Segment[];
  /** The pieces that neither moved nor changed. */
  readonly still: readonly Segment[];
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
  /** The places of the terminals and marks that stay. */
  private readonly stayers: ReadonlySet<string>;

  /** A move of `selection` by `transform`. */
  public constructor(sheet: Sheet, selection: Selection, transform: Transform) {
    this.sheet = sheet;
    this.selection = selection;
    this.transform = transform;
    this.nets = new Connectivity(sheet);
    const staying = sheet.design.components.filter((component) => !this.isChosen(component));
    const pins = staying.flatMap((component) => sheet.catalog.terminals(component).map((terminal) => terminal.at));
    this.stayers = new Set([...pins, ...sheet.stayingMarks(selection)].map((at) => Geometry.key(at)));
  }

  /**
   * The design after the move; nothing when it would part or join nets other than by an anchor laid on something. A turn
   * or flip that the pieces next to the terminals cannot follow as they are, because the terminals change sides, has a
   * path searched for those pieces alone.
   */
  public apply(): Edited | undefined {
    const followed = this.attempt(false);
    return followed === undefined && this.transform.reorients ? this.attempt(true) : followed;
  }

  /** The move with the pieces at the anchors stretched, or with `searched` drawn again. */
  private attempt(searched: boolean): Edited | undefined {
    const design = this.sheet.design;
    const components = design.components.map((component) => this.component(component));
    const anchors = this.anchors(components);
    const terminals = this.sheet.terminals().map((terminal) => terminal.at);
    const pieces = WireSet.normal(design.wires, [...terminals, ...this.sheet.markPoints()]);
    const carried = this.carried(pieces, anchors);
    const staying = pieces.filter((piece) => !carried.has(piece));
    const moved = [...carried].map((piece) => this.shifted(piece));
    const stretched = this.stretched(staying, anchors, searched);
    const paths = this.paths(staying, anchors, searched);
    const drawn = this.drawn(components, [...stretched.wires, ...moved], paths, searched);
    if (drawn === undefined) {
      return undefined;
    }
    const wires = [...stretched.wires, ...moved, ...drawn];
    const after = this.sheet.trimmed({ ...design, components, wires, ...this.marked() });
    const still = stretched.still.filter((piece) =>
      after.wires.some((wire) => Geometry.liesOn(wire, [piece[0], piece[1]])),
    );
    if (!this.contacts(anchors, still).areAll(this.pairs(after, still))) {
      return undefined;
    }
    const inserted = this.sheet.inSeries(after, this.laidInSeries(components), still);
    return { design: Sheet.distinct(this.sheet.normal(inserted)), keys: this.keys(inserted) };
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
    for (const mark of this.sheet.chosenMarks(this.selection)) {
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
   * The staying wires after the pieces that follow an anchor alone were stretched or slid to it; with `searched`, those
   * pieces are taken away, to be drawn again.
   */
  private stretched(staying: readonly Segment[], anchors: ReadonlyMap<string, Anchor>, searched: boolean): Rewired {
    const stretching = new Stretching((at) => this.stayers.has(Geometry.key(at)) || anchors.has(Geometry.key(at)));
    let wires: Segment[] = [...staying];
    for (const anchor of anchors.values()) {
      const piece = this.stretches(staying, anchor);
      if (piece === undefined || !wires.includes(piece) || Geometry.same(anchor.from, anchor.to)) {
        continue;
      }
      const others = wires.filter((wire) => wire !== piece);
      if (searched) {
        wires = others;
        continue;
      }
      const [byX, byY] = Geometry.between(anchor.from, anchor.to);
      const across: Point = piece[0] === piece[2] ? [byX, 0] : [0, byY];
      const far = Geometry.other(piece, anchor.from);
      const start = Geometry.add(far, across);
      const followed = stretching.follow(others, far, across);
      wires = Geometry.same(start, anchor.to) ? followed : [...followed, Geometry.segment(start, anchor.to)];
    }
    return { wires, still: staying.filter((piece) => wires.includes(piece)) };
  }

  /**
   * The wires to draw from nothing: a lead from the old place to the new for each anchor that sits on something that
   * stays and, with `searched`, a path from the far end of each piece that would have been stretched.
   */
  private paths(staying: readonly Segment[], anchors: ReadonlyMap<string, Anchor>, searched: boolean): Lead[] {
    return [...anchors.values()].flatMap((anchor) => {
      const piece = this.stretches(staying, anchor);
      const ends = staying.some((each) => Geometry.ends(each).some((end) => Geometry.same(end, anchor.from)));
      const held = ends || this.stayers.has(Geometry.key(anchor.from));
      if (!held || Geometry.same(anchor.from, anchor.to) || (piece !== undefined && !searched)) {
        return [];
      }
      return [{ anchor, from: piece === undefined ? anchor.from : Geometry.other(piece, anchor.from) }];
    });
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
    const drawn: Segment[] = [];
    for (const [place, { anchor, from }] of leads.entries()) {
      // A searched path keeps off every wire, its own net's too: it must not swallow a piece that stays.
      const net = searched ? `searched ${String(place)}` : this.nets.netAt(anchor.from);
      const router = new Router(obstacles, net);
      const corner: Point = anchor.upright ? [anchor.to[0], from[1]] : [from[0], anchor.to[1]];
      const path = searched
        ? router.route(from, anchor.to, !anchor.upright)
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
    const later = new Connectivity(new Sheet(after, this.sheet.catalog));
    const marks = new Sheet(after, this.sheet.catalog).markPoints();
    return [
      ...this.sheet.terminals().map((terminal): [string, string] => {
        return [this.nets.netOfTerminal(terminal.id) ?? "", later.netOfTerminal(terminal.id) ?? ""];
      }),
      ...this.sheet
        .markPoints()
        .map((at, place): [string, string] => [this.nets.netAt(at), later.netAt(marks[place] ?? at)]),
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
