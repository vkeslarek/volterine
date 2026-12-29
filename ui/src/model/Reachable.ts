/**
 * What a wire in hand may end on: what it joins, what it joins through a converter, and what it never joins. Read from
 * the types of the catalog alone, so that a type added to it needs nothing here.
 */

import type { Part, Setting } from "./Catalog";
import { Connectivity } from "./Connectivity";
import type { Params } from "./Design";
import type { Point } from "./Geometry";
import { NetTypes } from "./NetTypes";
import type { Sheet } from "./Sheet";
import { Sizing } from "./Sizing";
import { WireTypes, type Resize, type WireType } from "./WireTypes";

/** What a wire in hand and something else may do. */
export type Verdict =
  | { readonly kind: "joins" }
  | {
      readonly kind: "converts";
      readonly choices: readonly string[];
      /** The params a choice starts with to fit the two widths, by part. */
      readonly fitted?: Readonly<Record<string, Params>>;
    }
  /** Joined by a click and then flagged by the checks, as two outputs on one wire are. */
  | { readonly kind: "flagged" }
  | { readonly kind: "never" };

/** One side of a join: its type, whether its value is given there, and the bits it carries. */
export interface Side {
  readonly type: WireType;
  readonly driven: boolean;
  readonly width: number;
}

/** The wire in hand begun at one point of a sheet. */
export class Reachable {
  /** What the wire is; none for one that began on empty sheet. */
  public readonly side: Side | undefined;
  /** The net it began on. */
  private readonly net: string;
  /** The drawing. */
  private readonly sheet: Sheet;

  /** The wire begun at `from`. */
  public constructor(sheet: Sheet, from: Point) {
    this.sheet = sheet;
    this.net = Connectivity.of(sheet).netAt(from);
    this.side = Reachable.sideAt(sheet, from);
  }

  /** What is at `at`: the type of its net, or of a lone terminal there, and whether something gives it its value. */
  public static sideAt(sheet: Sheet, at: Point): Side | undefined {
    const types = NetTypes.of(sheet);
    const type = types.at(at) ?? types.begun(at);
    if (type === undefined) {
      return undefined;
    }
    const net = Connectivity.of(sheet).netAt(at);
    const driven = types.driven(net) || sheet.terminalAt(at)?.drives === true;
    const width = types.typeOf(net) === undefined ? (sheet.terminalAt(at)?.width ?? 1) : types.widthOf(net);
    return { type, driven, width };
  }

  /** What ending the wire at `at` does. */
  public at(at: Point): Verdict {
    const nets = Connectivity.of(this.sheet);
    const net = nets.netAt(at);
    const other = Reachable.sideAt(this.sheet, at);
    if (this.side === undefined || other === undefined || net === this.net) {
      return { kind: "joins" };
    }
    const verdict = Reachable.between(this.sheet, this.side, other);
    // Ground and supplies hold a level of their own: a converter has nothing to say to them.
    const marked = this.marked(net) || this.marked(this.net);
    return verdict.kind === "converts" && marked ? { kind: "never" } : verdict;
  }

  /** Whether `net` is ground or a supply. */
  private marked(net: string): boolean {
    const nets = Connectivity.of(this.sheet);
    const supplies = new Set(this.sheet.catalog.data.supplies.map((supply) => supply.label));
    return (
      nets.isGround(net) ||
      this.sheet.design.labels.some((label) => supplies.has(label.name) && nets.netAt(label.at) === net)
    );
  }

  /** What a part offers the wire directly: the ports of its starting model that join it, the best first. */
  public ports(part: Part): string[] {
    return this.found(part, "joins");
  }

  /** The port of a part the wire reaches through a converter; none for a wire of a ground or a supply. */
  public through(part: Part): string | undefined {
    return this.marked(this.net) ? undefined : this.found(part, "converts")[0];
  }

  /**
   * The params that make `part` carry the wire's bits on `port`, for a port whose width a setting of the part gives; a
   * part with groups gets one bit to each.
   */
  public fitted(part: Part, port: string): Params | undefined {
    const { catalog } = this.sheet;
    const wanted = this.side?.width;
    const spec = catalog.module(part.models[0] ?? "")?.ports.find((each) => each.name === port.split("[")[0]);
    if (wanted === undefined || spec === undefined) {
      return undefined;
    }
    const generic = /^Bit<(?:UInt<(\w+)>|(\w+))>$/.exec(spec.nature);
    const size = part.sizes?.[generic?.[1] ?? generic?.[2] ?? ""];
    const grouped = part.repeats?.groupsOf !== undefined && port.startsWith(part.repeats.array);
    const setting = part.settings?.find((each) => size?.kind === "param" && each.param === size.param);
    if (setting === undefined || grouped || wanted < setting.least || wanted > setting.most) {
      return undefined;
    }
    const params: Record<string, string> = { [setting.param]: String(wanted) };
    if (part.repeats?.groupsOf === setting.param) {
      params[part.repeats.param] = Sizing.pieces(wanted, 1);
    }
    return params;
  }

  /** The ports of a part's starting model that the wire may reach as `kind` says, the best first. */
  private found(part: Part, kind: Verdict["kind"]): string[] {
    const { catalog } = this.sheet;
    const module = catalog.module(part.models[0] ?? "");
    const found = part.ports.flatMap((port) => {
      const spec = module?.ports.find((each) => each.name === port.split("[")[0]);
      const type = spec === undefined ? undefined : catalog.data.wireTypes.namedBy(spec.nature);
      if (spec === undefined || type === undefined || this.side === undefined) {
        return [];
      }
      const driven = type.drivers === "one" && spec.gives;
      // A repeated port is joined at its first terminal.
      const name = part.repeats?.array === port ? `${port}[0]` : port;
      const own = new Sizing(part, part.starts).width(name, spec.nature);
      const width = this.fitted(part, name) === undefined ? own : this.side.width;
      const verdict = Reachable.between(this.sheet, this.side, { type, driven, width });
      return verdict.kind === kind ? [{ name, driven }] : [];
    });
    // A wire with no output on it takes an output first; one that has it takes an input.
    const wanted = this.side?.driven !== true;
    return [...found.filter((each) => each.driven === wanted), ...found.filter((each) => each.driven !== wanted)].map(
      (each) => each.name,
    );
  }

  /** What a wire of one side and something of another may do. */
  private static between(sheet: Sheet, wire: Side, other: Side): Verdict {
    const { wireTypes } = sheet.catalog.data;
    const together = wireTypes.ofNet([wire.type.id, other.type.id]);
    if (together?.joins.includes(wire.type.id) === true && together.joins.includes(other.type.id)) {
      if (together.resize !== undefined && wire.width !== other.width) {
        return Reachable.resized(sheet, together.resize, wire, other);
      }
      const twice = together.drivers === "one" && wire.driven && other.driven;
      return twice ? { kind: "flagged" } : { kind: "joins" };
    }
    const [first, second] = WireTypes.leading(wire, other, (side) => side.type);
    const own = first.type.converters[second.type.id];
    const converters = own ?? second.type.converters[first.type.id];
    const directed = own === undefined ? second : first;
    // A bus takes the converters whose width a setting gives, set to its own; a single bit takes the others.
    const bits = Math.max(wire.width, other.width);
    const fitted: Record<string, Params> = {};
    const choices = (directed.driven ? converters?.from : converters?.to)?.filter((id) => {
      const part = sheet.catalog.part(id);
      const setting = part === undefined ? undefined : Reachable.widthOf(part);
      if (setting === undefined) {
        return part !== undefined && bits === 1;
      }
      fitted[id] = { [setting.param]: String(bits) };
      return bits >= setting.least && bits <= setting.most;
    });
    if (choices === undefined || choices.length === 0) {
      return { kind: "never" };
    }
    return Object.keys(fitted).length === 0 ? { kind: "converts", choices } : { kind: "converts", choices, fitted };
  }

  /** The setting of a part that gives the width of a port of it; none for a part of single bits. */
  private static widthOf(part: Part): Setting | undefined {
    const sized = Object.values(part.sizes ?? {}).flatMap((size) => (size.kind === "param" ? [size.param] : []));
    return part.settings?.find((setting) => sized.includes(setting.param));
  }

  /**
   * The parts between two widths, by the way the value goes, each set to fit: the groups of a splitter or a joiner, or
   * the bits a bit select takes. Two wires that both give a value, or neither, take none.
   */
  private static resized(sheet: Sheet, resize: Resize, wire: Side, other: Side): Verdict {
    if (wire.driven === other.driven) {
      return { kind: "never" };
    }
    const [source, target] = wire.driven ? [wire, other] : [other, wire];
    const [widest, narrowest] = [Math.max(source.width, target.width), Math.min(source.width, target.width)];
    const ids = source.width > target.width ? resize.wider : resize.narrower;
    const fitted: Record<string, Params> = {};
    const choices = ids.filter((id) => {
      const part = sheet.catalog.part(id);
      if (part === undefined) {
        return false;
      }
      const params: Record<string, string> = {};
      const span = Object.values(part.sizes ?? {}).find((size) => size.kind === "span");
      if (part.repeats?.groupsOf !== undefined) {
        params[part.repeats.groupsOf] = String(widest);
        params[part.repeats.param] = Sizing.pieces(widest, narrowest);
      } else if (span !== undefined) {
        params[span.low] = "0";
        params[span.high] = String(narrowest - 1);
        params[span.of] = String(widest);
      }
      fitted[id] = params;
      return true;
    });
    return choices.length === 0 ? { kind: "never" } : { kind: "converts", choices, fitted };
  }
}
