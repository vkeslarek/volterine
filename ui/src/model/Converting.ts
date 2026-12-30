/**
 * The converter between a wire in hand and what it is ended on: a part laid near the end, a wire to each of its two
 * sides, all one edit. The place is free of every part and wire, and the nets of before stay as they were but for the
 * two the converter stands between.
 */

import type { Terminal } from "./Catalog";
import type { Component, Params } from "./Design";
import { Connectivity } from "./Connectivity";
import { Geometry, type Box, type Orientation, type Point, type Segment } from "./Geometry";
import { Joining } from "./Joining";
import { Keys } from "./Keys";
import { PartText } from "./PartText";
import { Reachable } from "./Reachable";
import { Sheet, type Edited } from "./Sheet";
import type { WireType } from "./WireTypes";

/** The grid steps a converter is tried at from the end, back along the wire, and to each side of it. */
const BACK: readonly number[] = [4, 6, 8, 10, 13, 16, 20];
const ASIDE: readonly number[] = [0, -3, 3, -6, 6, -9, 9, -12, 12];
/** How many places are wired and checked before one is given up, and how many more once one takes the converter. */
const TRIED = 48;
const MORE = 10;
/** The corners two leads may have and be taken at once: one each. */
const PLAIN = 2;
/** What a crossing of wires costs beside a corner, in grid steps of wire. */
const CORNER = 6;
const CROSSING = 8;
/** What a lead under a symbol or a caption costs: taken only where no place keeps both leads in the open. */
const HIDDEN = 1000;

/** The two pins of a converter: the one on the wire's side and the one on the other. */
interface Pins {
  readonly wire: Point;
  readonly end: Point;
}

/** A place a converter could lie, and how good it looks. */
interface Place {
  readonly component: Component;
  readonly pins: Pins;
  readonly cost: number;
}

/** A converter wired, and how its two leads read. */
interface Wired {
  readonly converted: Converted;
  readonly corners: number;
  readonly crossings: number;
  /** The leads that run under a symbol or a caption. */
  readonly hidden: number;
  readonly cost: number;
}

/** A converter that is in place: the edit and the part it added. */
export interface Converted extends Edited {
  readonly component: Component;
}

/** Laying a converter. */
export class Converting {
  /** The sheet it is laid on. */
  private readonly sheet: Sheet;
  /** Where the wire began. */
  private readonly from: Point;
  /** Where it was ended. */
  private readonly to: Point;

  /** A converter between the points `from` and `to` of `sheet`. */
  public constructor(sheet: Sheet, from: Point, to: Point) {
    this.sheet = sheet;
    this.from = from;
    this.to = to;
  }

  /**
   * The part `id` wired between the two: of the places tried, the first whose leads turn once each at most, cross
   * nothing and run under no symbol and no caption, else the one that reads best. Nothing when no place near the end
   * takes it.
   */
  public place(id: string, fitted: Params = {}): Converted | undefined {
    const places = this.places(id, fitted).sort((left, right) => left.cost - right.cost);
    let best: Wired | undefined;
    let last = TRIED;
    for (let tried = 0; tried < Math.min(last, places.length); tried += 1) {
      const place = places[tried];
      if (place === undefined) {
        break;
      }
      const wired = this.wired(place, best?.cost ?? Number.POSITIVE_INFINITY);
      if (wired !== undefined) {
        last = best === undefined ? Math.min(TRIED, tried + MORE) : last;
        best = wired;
        if (wired.corners <= PLAIN && wired.crossings === 0 && wired.hidden === 0) {
          break;
        }
      }
    }
    return best?.converted;
  }

  /** Every free place for the part `id` around the end of the wire. */
  private places(id: string, fitted: Params): Place[] {
    const part = this.sheet.catalog.part(id);
    const wire = Reachable.sideAt(this.sheet, this.from)?.type;
    if (part === undefined || wire === undefined) {
      return [];
    }
    const made = this.sheet.newComponent(part, [0, 0], { turn: part.turn, mirror: false });
    const sample = { ...made, params: { ...made.params, ...fitted } };
    const taken = [...this.sheet.design.components.map((each) => this.sheet.catalog.bounds(each)), ...this.captions()];
    const found: Place[] = [];
    for (const center of this.centers()) {
      for (const orientation of Converting.orientations()) {
        const component = { ...sample, ...orientation, at: center };
        const terminals = this.sheet.catalog.terminals(component);
        const sides = this.sides(terminals, wire);
        const [own, other] = [sides?.[0], sides?.[1]];
        const box = Converting.grown(this.sheet.catalog.bounds(component));
        const pins = own === undefined || other === undefined ? undefined : { wire: own.at, end: other.at };
        if (pins !== undefined && this.isFree(box, taken, pins)) {
          found.push({ component, pins, cost: this.cost(component, pins) });
        }
      }
    }
    return found;
  }

  /**
   * The terminal of a converter on the wire's side and the one on the other: each joins the type on its side with the
   * same bits, a terminal of that very type first; for two widths of one type, a source taken by an input and given by
   * an output.
   */
  private sides(terminals: readonly Terminal[], wire: WireType): [Terminal, Terminal] | undefined {
    const [from, to] = [Reachable.sideAt(this.sheet, this.from), Reachable.sideAt(this.sheet, this.to)];
    if (from === undefined || to === undefined || to.type.id !== wire.id) {
      const own = this.side(terminals, wire, from?.width);
      const rest = terminals.filter((terminal) => terminal !== own && terminal.wireType !== wire.id);
      const other = to === undefined ? rest[0] : this.side(rest, to.type, to.width);
      return own === undefined || other === undefined ? undefined : [own, other];
    }
    const own = terminals.find((each) => each.width === from.width && each.drives !== from.driven);
    const other = terminals.find((each) => each !== own && each.width === to.width && each.drives !== to.driven);
    return own === undefined || other === undefined ? undefined : [own, other];
  }

  /** The terminal of `terminals` for a side of type `type` and, when known, of `width` bits. */
  private side(terminals: readonly Terminal[], type: WireType, width: number | undefined): Terminal | undefined {
    const { wireTypes } = this.sheet.catalog.data;
    const wide = terminals.filter((terminal) => width === undefined || terminal.width === width);
    const joins = (terminal: Terminal): boolean =>
      wireTypes.ofNet([type.id, terminal.wireType])?.joins.includes(type.id) === true;
    return wide.find((terminal) => terminal.wireType === type.id) ?? wide.find(joins);
  }

  /** The points around the end where a converter may have its middle: back towards the start, and to either side. */
  private centers(): Point[] {
    const [across, down] = Geometry.between(this.to, this.from);
    const level = Math.abs(across) >= Math.abs(down);
    const sign = Math.sign(level ? across : down) || -1;
    return BACK.flatMap((back) =>
      ASIDE.map((aside): Point => {
        const along = sign * back;
        return level ? [this.to[0] + along, this.to[1] + aside] : [this.to[0] + aside, this.to[1] + along];
      }),
    );
  }

  /** Every way a part may lie. */
  private static orientations(): Orientation[] {
    return [false, true].flatMap((mirror) => [0, 1, 2, 3].map((turn) => ({ turn, mirror })));
  }

  /** A box with the room a part needs about it, so that its name does not lie on another. */
  private static grown(box: Box): Box {
    return [box[0] - 0.5, box[1] - 1, box[2] + 0.5, box[3] + 1];
  }

  /** Whether nothing lies under `box` and the pins touch nothing. */
  private isFree(box: Box, parts: readonly Box[], pins: Pins): boolean {
    const overlaps = (other: Box): boolean =>
      box[0] < other[2] && other[0] < box[2] && box[1] < other[3] && other[1] < box[3];
    const under = this.sheet.design.wires.some((wire) => overlaps(Geometry.box(...Geometry.ends(wire))));
    const marked = [...this.sheet.marks(), this.from, this.to].some((point) => Geometry.holds(box, point));
    const touched = [pins.wire, pins.end].some((pin) => this.sheet.isJoint(pin));
    return !under && !marked && !touched && !parts.some(overlaps);
  }

  /** How long the two wires would be, with a charge for a pin that faces away from where its wire goes. */
  private cost(component: Component, pins: Pins): number {
    const away = (pin: Point, goal: Point): number => {
      const [outX, outY] = Geometry.between(component.at, pin);
      const [goalX, goalY] = Geometry.between(component.at, goal);
      return outX * goalX + outY * goalY > 0 ? 0 : 12;
    };
    // The end counts double, so that the converter is by where the wire was dropped.
    const wires = Converting.apart(this.from, pins.wire) + 2 * Converting.apart(this.to, pins.end);
    const bends = [
      [this.from, pins.wire],
      [this.to, pins.end],
    ].filter(([one, two]) => one !== undefined && two !== undefined && one[0] !== two[0] && one[1] !== two[1]).length;
    return wires + 3 * bends + away(pins.wire, this.from) + away(pins.end, this.to);
  }

  /** What the names and values written beside the parts cover. */
  private captions(): Box[] {
    return [...PartText.placed(this.sheet).values()].flatMap(({ name, values }) =>
      [name, ...values].map((line) => PartText.box(line)),
    );
  }

  /**
   * The sheet with the part and its two wires, when they read better than `under` and change no net but the two the part
   * stands between. What costs least to know is asked first: the leads as they fly, then as they run, then the nets.
   */
  private wired(place: Place, under: number): Wired | undefined {
    const { component, pins } = place;
    if (Converting.apart(this.from, pins.wire) + Converting.apart(pins.end, this.to) >= under) {
      return undefined;
    }
    const { catalog, design } = this.sheet;
    const added = new Sheet({ ...design, components: [...design.components, component] }, catalog);
    const first = added.route(this.from, pins.wire, false);
    const one = new Sheet(added.wired(first), catalog);
    const second = one.route(pins.end, this.to, false);
    const two = one.wired(second);
    const leads = [...first, ...second];
    const solid = [...added.design.components.map((each) => catalog.bounds(each)), ...this.captions()];
    const hidden = leads.filter((lead) => solid.some((box) => Converting.under(lead, box))).length;
    const corners = first.length + second.length - 2;
    const crossings = leads.flatMap((lead) =>
      [...design.wires, ...leads].filter((wire) => Converting.cross(lead, wire)),
    );
    const length = leads.reduce((sum, lead) => sum + Converting.apart(...Geometry.ends(lead)), 0);
    const cost = length + CORNER * corners + CROSSING * crossings.length + HIDDEN * hidden;
    if (cost >= under) {
      return undefined;
    }
    const after = new Sheet(two, catalog);
    if (!this.stands(after, component) || Joining.refusal(this.sheet, after) !== undefined) {
      return undefined;
    }
    return {
      converted: { design: two, keys: [Keys.component(component)], component },
      corners,
      crossings: crossings.length,
      hidden,
      cost,
    };
  }

  /** The steps of the grid between two points. */
  private static apart(one: Point, two: Point): number {
    return Math.abs(one[0] - two[0]) + Math.abs(one[1] - two[1]);
  }

  /** Whether a wire runs inside `box`, not merely up to its edge. */
  private static under(wire: Segment, box: Box): boolean {
    const [left, top, right, bottom] = Geometry.box(...Geometry.ends(wire));
    return left < box[2] - 0.25 && right > box[0] + 0.25 && top < box[3] - 0.25 && bottom > box[1] + 0.25;
  }

  /** Whether two wires cross at a point that is an end of neither. */
  private static cross(one: Segment, other: Segment): boolean {
    const [level, upright] = one[1] === one[3] ? [one, other] : [other, one];
    if (level[1] !== level[3] || upright[0] !== upright[2]) {
      return false;
    }
    const between = (at: number, from: number, to: number) => at > Math.min(from, to) && at < Math.max(from, to);
    return between(upright[0], level[0], level[2]) && between(level[1], upright[1], upright[3]);
  }

  /** Whether in `after` each side of `component` has joined exactly the net it was wired to, and no other net moved. */
  private stands(after: Sheet, component: Component): boolean {
    const [was, is] = [Connectivity.of(this.sheet), Connectivity.of(after)];
    const own = new Set(this.sheet.catalog.terminals(component).map((terminal) => terminal.id));
    const sides = [was.netAt(this.from), was.netAt(this.to)];
    const kept = [...was.terminalNets()].every(([id, net]) => {
      const now = is.netOfTerminal(id) ?? "";
      const before = was.terminalsOf(net);
      const others = is.terminalsOf(now).filter((each) => !own.has(each));
      return others.length === before.length && others.every((each) => before.includes(each));
    });
    return (
      kept &&
      sides[0] !== sides[1] &&
      this.sheet.catalog.terminals(component).every((terminal) => {
        const net = is.netOfTerminal(terminal.id) ?? "";
        const side = is.netAt(this.from) === net || is.netAt(this.to) === net;
        return !side ? is.terminalsOf(net).length === 1 : is.terminalsOf(net).filter((id) => own.has(id)).length === 1;
      })
    );
  }
}
