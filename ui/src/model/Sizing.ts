/**
 * The shape of a part for one component: how many terminals it has, how many bits each carries, and what is written by
 * them. All of it is data of the catalog read with the component's params; the core's `Sizing` is its twin.
 */

import type { Part, Size } from "./Catalog";
import type { Params } from "./Design";
import { ParamGrid } from "./ParamGrid";

/** A part with the params of one component. */
export class Sizing {
  /** The part. */
  private readonly part: Part;
  /** The params. */
  private readonly params: Params;

  /** The shape of `part` with `params`. */
  public constructor(part: Part, params: Params) {
    this.part = part;
    this.params = params;
  }

  /** The text of `name`: as set, else as the part starts. */
  public text(name: string): string | undefined {
    return (this.params[name] ?? this.part.starts[name])?.trim();
  }

  /** The whole number `name` says. */
  private number(name: string): number | undefined {
    const text = this.text(name);
    const found = text === undefined || !/^\d+$/.test(text) ? undefined : Number(text);
    return found;
  }

  /** The number of elements a text asks for: a number, or one for each sign of a text such as `+-`. */
  public static counted(written: string): number {
    return /^[+-]+$/.test(written.trim()) ? written.trim().length : Number(written);
  }

  /** The widths that `text` lists, low bits first; nothing when one is no whole number above nought. */
  public static listed(text: string): number[] | undefined {
    const widths = text.split(",").map((each) => each.trim());
    return widths.every((each) => /^[1-9]\d*$/.test(each)) ? widths.map(Number) : undefined;
  }

  /** The widths of the groups of the repeated port, for a part that has groups. */
  public groups(): readonly number[] | undefined {
    const { repeats } = this.part;
    if (repeats?.groupsOf === undefined) {
      return undefined;
    }
    const set = Sizing.listed(this.params[repeats.param] ?? "");
    const found = set ?? Sizing.listed(this.part.starts[repeats.param] ?? "");
    return found === undefined || found.length > repeats.most ? undefined : found;
  }

  /** The bits the groups of the repeated port share. */
  private total(): number {
    const { repeats } = this.part;
    return repeats?.groupsOf === undefined ? 0 : (this.number(repeats.groupsOf) ?? 0);
  }

  /** The text of the groups as the component has it. */
  public written(): string {
    const { repeats } = this.part;
    return repeats === undefined ? "" : (this.text(repeats.param) ?? "");
  }

  /** The common ways to open the bus, each with its widths: one bit to a wire, two halves, bytes. */
  public presets(): [string, string][] {
    const bits = this.total();
    const found: [string, string][] = [["1 bit each", Sizing.pieces(bits, 1)]];
    if (bits >= 4) {
      found.push(["Halves", Sizing.pieces(bits, Math.ceil(bits / 2))]);
    }
    if (bits > 8) {
      found.push(["Bytes", Sizing.pieces(bits, 8)]);
    }
    return found;
  }

  /** The groups for `bits`: those of the same common way as now, else as they are. */
  public regrouped(bits: number): string {
    const { repeats } = this.part;
    const now = this.written();
    const way = this.presets().find(([, widths]) => widths === now)?.[0];
    if (repeats?.groupsOf === undefined || way === undefined) {
      return now;
    }
    const changed = new Sizing(this.part, { ...this.params, [repeats.groupsOf]: String(bits) });
    return changed.presets().find(([title]) => title === way)?.[1] ?? Sizing.pieces(bits, 1);
  }

  /** The elements of the repeated port; nought for a part that has none. */
  public count(): number {
    const { repeats } = this.part;
    if (repeats === undefined) {
      return 0;
    }
    if (repeats.groupsOf !== undefined) {
      return this.groups()?.length ?? 0;
    }
    const text = this.text(repeats.param);
    const written = text === undefined ? undefined : Sizing.counted(text);
    const fits =
      written !== undefined &&
      written >= repeats.least &&
      written <= repeats.most &&
      ((repeats.among?.length ?? 0) === 0 || repeats.among?.includes(written) === true);
    const found = fits ? written : repeats.least;
    return repeats.ofTwo === true ? 2 ** found : found;
  }

  /** What the generic `size` is, for the element `place` of the repeated port. */
  private value(size: Size, place: number): number {
    const repeated = (name: string): boolean => this.part.repeats?.param === name && this.part.repeats.ofTwo !== true;
    switch (size.kind) {
      case "param":
        return repeated(size.param) ? this.count() : (this.number(size.param) ?? 1);
      case "log2": {
        const values = repeated(size.param) ? this.count() : (this.number(size.param) ?? 2);
        return Math.ceil(Math.log2(Math.max(values, 2)));
      }
      case "span": {
        const [low, high] = [this.number(size.low), this.number(size.high)];
        return low === undefined || high === undefined ? 1 : Math.max(high - low + 1, 1);
      }
      case "length":
        return (this.text(size.param) ?? "1").length;
      case "pairs":
        return this.rows("points", size.param);
      case "rows":
        return this.rows("matrix", size.param);
      case "count":
        return this.rows("numbers", size.param);
      case "row_bits":
        return Math.ceil(Math.log2(Math.max(this.rows("matrix", size.param), 3)));
      case "two_to":
        return 2 ** (repeated(size.param) ? this.count() : (this.number(size.param) ?? 1));
      case "element":
        return this.elementWidth(place);
    }
  }

  /** The rows of the table `name`, written as a param of `kind` is. */
  private rows(kind: "points" | "matrix" | "numbers", name: string): number {
    return ParamGrid.cells(kind, this.text(name) ?? "").length;
  }

  /** The whole number the setting `name` says, or the elements of the repeated port it is the param of. */
  public setting(name: string): number | undefined {
    return this.part.repeats?.param === name ? this.count() : this.number(name);
  }

  /** The bits of the element `place` of the repeated port. */
  private elementWidth(place: number): number {
    return this.groups()?.[place] ?? 1;
  }

  /** The generic that gives the width of the port `base`, written as `nature`; empty when none does. */
  public generic(base: string, nature: string): string {
    if (this.part.wires?.includes(base) === true) {
      return "N";
    }
    const found = /^Bit<(?:UInt<(\w+)>|(\w+))>$/.exec(nature);
    return found?.[1] ?? found?.[2] ?? "";
  }

  /** The bits the terminal `terminal`, whose module writes its type as `nature`, carries. */
  public width(terminal: string, nature: string): number {
    const [base = "", rest] = terminal.split("[");
    const place = rest === undefined ? 0 : Number.parseInt(rest, 10);
    const { repeats } = this.part;
    if (repeats?.array === base && repeats.groupsOf !== undefined) {
      return this.elementWidth(place);
    }
    const size = this.part.sizes?.[this.generic(base, nature)];
    return size === undefined ? 1 : this.value(size, place);
  }

  /** The name written by the element `place` of the repeated port: its bits, or else its number. */
  public label(place: number): string {
    const groups = this.groups();
    if (groups === undefined) {
      return String(place);
    }
    const low = groups.slice(0, place).reduce((sum, width) => sum + width, 0);
    const width = groups[place] ?? 1;
    return width === 1 ? String(low) : `${String(low + width - 1)}:${String(low)}`;
  }

  /** What is wrong with the groups, when they do not add up. */
  public groupsFault(): string | undefined {
    const { repeats } = this.part;
    if (repeats?.groupsOf === undefined) {
      return undefined;
    }
    const written = Sizing.listed(this.text(repeats.param) ?? "");
    const total = this.number(repeats.groupsOf) ?? 0;
    if (written === undefined || written.length > repeats.most) {
      return "Widths of one bit or more with commas between, such as 4,4";
    }
    const sum = written.reduce((found, width) => found + width, 0);
    return sum === total ? undefined : `the groups add up to ${String(sum)} of ${String(total)} bits`;
  }

  /** The groups of `total` bits in pieces of `width`, the last one taking what is left: `4,4` or `3,3,2`. */
  public static pieces(total: number, width: number): string {
    const whole = Math.max(1, Math.min(width, total));
    const count = Math.ceil(total / whole);
    return Array.from({ length: count }, (_, each) => Math.min(whole, total - each * whole)).join(",");
  }
}
