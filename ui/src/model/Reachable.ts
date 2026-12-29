/**
 * What a wire in hand may end on: what it joins, what it joins through a converter, and what it never joins. Read from
 * the types of the catalog alone, so that a type added to it needs nothing here.
 */

import type { Part } from "./Catalog";
import { Connectivity } from "./Connectivity";
import type { Point } from "./Geometry";
import { NetTypes } from "./NetTypes";
import type { Sheet } from "./Sheet";
import type { WireType } from "./WireTypes";

/** What a wire in hand and something else may do. */
export type Verdict =
  | { readonly kind: "joins" }
  | { readonly kind: "converts"; readonly choices: readonly string[] }
  /** Joined by a click and then flagged by the checks, as two outputs on one wire are. */
  | { readonly kind: "flagged" }
  | { readonly kind: "never" };

/** One side of a join: its type, and whether its value is given there. */
export interface Side {
  readonly type: WireType;
  readonly driven: boolean;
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
    return { type, driven };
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

  /** The ports of a part's starting model that the wire may reach as `kind` says, the best first. */
  private found(part: Part, kind: Verdict["kind"]): string[] {
    const { catalog } = this.sheet;
    const module = catalog.module(part.models[0] ?? "");
    const found = part.ports.flatMap((port) => {
      const spec = module?.ports.find((each) => each.name === port.split("[")[0]);
      const type = spec === undefined ? undefined : catalog.data.wireTypes.namedBy(spec.nature);
      if (type === undefined || this.side === undefined) {
        return [];
      }
      const driven = type.drivers === "one" && spec?.gives === true;
      const verdict = Reachable.between(this.sheet, this.side, { type, driven });
      // A repeated port is joined at its first terminal.
      const name = part.repeats?.array === port ? `${port}[0]` : port;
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
      const twice = together.drivers === "one" && wire.driven && other.driven;
      return twice ? { kind: "flagged" } : { kind: "joins" };
    }
    const own = wire.type.converters[other.type.id];
    const converters = own ?? other.type.converters[wire.type.id];
    const directed = own === undefined ? other : wire;
    const choices = (directed.driven ? converters?.from : converters?.to)?.filter(
      (id) => sheet.catalog.part(id) !== undefined,
    );
    return choices === undefined || choices.length === 0 ? { kind: "never" } : { kind: "converts", choices };
  }
}
