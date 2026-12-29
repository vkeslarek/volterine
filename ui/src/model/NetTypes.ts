/**
 * The type of each net of a drawing, worked out from what is on it and never stored: the highest rank among its
 * terminals, grounds and supplies. The same rule as the core's, read while drawing.
 */

import { Connectivity } from "./Connectivity";
import { Geometry, type Point, type Segment } from "./Geometry";
import { Sheet } from "./Sheet";
import type { WireType } from "./WireTypes";

/** What is on a net and has a type: a terminal, a ground or a supply. */
export interface Member {
  /** `part.port`, or what names the ground or the supply. */
  readonly id: string;
  readonly wireType: string;
  readonly drives: boolean;
  /** The bits its wire carries. */
  readonly width: number;
  /** Whether it is a ground or a supply symbol. */
  readonly mark: boolean;
  /** Where it is. */
  readonly at: Point;
}

/** A member a net cannot hold, with one that makes the net what it is. */
export interface Clash {
  readonly stranger: Member;
  readonly holder: Member;
  /** Whether something that a wire or a pin joins to the stranger drives the net already. */
  readonly driven: boolean;
}

/** Two terminals of one net that carry different numbers of bits: `source` gives the value when one of them does. */
export interface Mismatch {
  readonly source: Member;
  readonly other: Member;
}

/** How a connection point is drawn. */
export interface ConnectionLook {
  readonly shape: WireType["terminal"];
  /** The type, when something there has one. */
  readonly type: WireType | undefined;
  /** The degrees a shape that points faces. */
  readonly pointing: number;
}

/** The types of the nets of a sheet. */
export class NetTypes {
  /** Those already worked out, by the drawing. */
  private static readonly read = new WeakMap<Sheet["design"], NetTypes>();
  /** The members of each net. */
  private readonly members = new Map<string, Member[]>();
  /** The nets. */
  private readonly nets: Connectivity;
  /** The types. */
  private readonly sheet: Sheet;

  /** The types of the nets of `sheet`, worked out once for each drawing. */
  public static of(sheet: Sheet): NetTypes {
    let found = NetTypes.read.get(sheet.design);
    if (found === undefined) {
      found = new NetTypes(sheet);
      NetTypes.read.set(sheet.design, found);
    }
    return found;
  }

  /** The types of the nets of `sheet`. */
  private constructor(sheet: Sheet) {
    this.sheet = sheet;
    this.nets = Connectivity.of(sheet);
    const { design, catalog } = sheet;
    const { marks } = catalog.data.wireTypes;
    for (const terminal of sheet.terminals()) {
      const { id, wireType, drives, at, width } = terminal;
      this.add(this.nets.netOfTerminal(id) ?? "", { id, wireType, drives, mark: false, at, width });
    }
    for (const at of design.grounds) {
      this.add(this.nets.netAt(at), {
        id: "a ground symbol",
        wireType: marks,
        drives: false,
        mark: true,
        at,
        width: 1,
      });
    }
    const supplies = new Set(catalog.data.supplies.map((supply) => supply.label));
    for (const label of design.labels.filter((each) => supplies.has(each.name))) {
      const id = `the supply \`${label.name}\``;
      this.add(this.nets.netAt(label.at), { id, wireType: marks, drives: false, mark: true, at: label.at, width: 1 });
    }
  }

  /** Adds a member to the net `net`. */
  private add(net: string, member: Member): void {
    const found = this.members.get(net);
    if (found === undefined) {
      this.members.set(net, [member]);
    } else {
      found.push(member);
    }
  }

  /** The type of the net `net`; none for a net with nothing on it that has one. */
  public typeOf(net: string): WireType | undefined {
    const members = this.members.get(net) ?? [];
    return this.sheet.catalog.data.wireTypes.ofNet(members.map((member) => member.wireType));
  }

  /** The bits the wires of the net `net` carry: those of what drives it, else the most among its terminals. */
  public widthOf(net: string): number {
    const members = this.members.get(net) ?? [];
    const driver = members.find((member) => member.drives);
    return driver?.width ?? members.reduce((widest, member) => Math.max(widest, member.width), 1);
  }

  /** The nets whose terminals of a type with widths do not agree, each with the two that are said. */
  public mismatches(): Mismatch[] {
    const { wireTypes } = this.sheet.catalog.data;
    return [...this.members.values()].flatMap((members) => {
      const buses = members.filter((member) => wireTypes.of(member.wireType)?.resize !== undefined);
      const source = buses.find((member) => member.drives) ?? buses[0];
      const other = buses.find((member) => member.width !== source?.width);
      return source === undefined || other === undefined ? [] : [{ source, other }];
    });
  }

  /** Whether something on the net `net` gives it its value. */
  public driven(net: string): boolean {
    return (this.members.get(net) ?? []).some((member) => member.drives);
  }

  /** The type of the net of `wire`. */
  public ofWire(wire: Segment): WireType | undefined {
    return this.typeOf(this.nets.netOfWire(wire));
  }

  /** How the point `at` of a connection looks: its terminal's own type, else its net's. */
  public look(at: Point): ConnectionLook {
    const found = this.sheet.terminals().find((terminal) => Geometry.same(terminal.at, at));
    const type = this.begun(at);
    return { shape: type?.terminal ?? "circle", type, pointing: found?.pointing ?? 0 };
  }

  /** The type a wire begun at `at` has: that of the terminal there, else that of the net. */
  public begun(at: Point): WireType | undefined {
    const found = this.sheet.terminals().find((terminal) => Geometry.same(terminal.at, at));
    return found === undefined ? this.at(at) : this.sheet.catalog.data.wireTypes.of(found.wireType);
  }

  /** The type of the net at `at`. */
  public at(at: Point): WireType | undefined {
    return this.typeOf(this.nets.netAt(at));
  }

  /**
   * Every pair of members that may not share the net they share. The one that holds the net is taken from what a wire
   * or a pin joins the stranger to, when something there does: a part that only a ground or a name joins to it comes
   * after, so that the two said are those the person put together.
   */
  public clashes(): Clash[] {
    const { design, catalog } = this.sheet;
    const drawn = Connectivity.of(new Sheet({ ...design, grounds: [], labels: [] }, catalog));
    return [...this.members].flatMap(([net, members]) => {
      const type = this.typeOf(net);
      if (type === undefined) {
        return [];
      }
      const all = members.filter((member) => member.wireType === type.id);
      const holders = [...all.filter((member) => !member.mark), ...all];
      return members
        .filter((member) => !type.joins.includes(member.wireType))
        .flatMap((stranger) => {
          const near = (other: Member) => drawn.netAt(other.at) === drawn.netAt(stranger.at);
          const holder = holders.find(near) ?? holders[0];
          const driven = members.some((other) => other.drives && near(other));
          return holder === undefined ? [] : [{ stranger, holder, driven }];
        });
    });
  }
}
