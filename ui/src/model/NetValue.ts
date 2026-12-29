/** The value of a net as it is written: what it is depends on the type of its wire. */

import { Quantity } from "./Quantity";
import type { WireType } from "./WireTypes";

/** The wire a value is read on. */
export interface Wired {
  readonly type: WireType;
  /** The bits it carries. */
  readonly width: number;
}

/** Where the text stands: the sheet has room for one way of writing a number, a table or a panel for two. */
export type Room = "sheet" | "panel";

/** The bits from which a whole number is read in hexadecimal. */
const HEXADECIMAL = 8;

/** Writing the values of nets. */
export class NetValue {
  /**
   * `value` on the wire `wire`: all of a whole number on a wire of whole numbers, else the number with the unit its
   * type gives a probe, to `digits` digits.
   */
  public static written(wire: Wired, value: number, room: Room, digits?: number): string {
    const held = NetValue.held(wire.type.states, wire.width, value);
    if (typeof held === "string") {
      return held;
    }
    if (held !== undefined || (wire.type.whole === true && Number.isFinite(value))) {
      return NetValue.whole(held ?? Math.round(value), wire.width, room);
    }
    // What is left of a solver's nought is nought.
    return Quantity.written(Math.abs(value) < 1e-9 ? 0 : value, wire.type.probe.unit, digits);
  }

  /**
   * What `value` says on `bits` wires that each hold one of `states`, its digits being their states with the lowest
   * wire first: the state of one wire; on a bus its number when each holds 0 or 1, else a state for each, the highest
   * first. Nothing for a wire that holds no states, or a value that is none of them.
   */
  public static held(states: readonly string[] | undefined, bits: number, value: number): string | number | undefined {
    const whole = Math.round(value);
    const radix = states?.length ?? 0;
    if (states === undefined || radix < 2 || !(whole >= 0 && whole < radix ** bits)) {
      return undefined;
    }
    const digits = Array.from({ length: bits }, (_, place) => Math.floor(whole / radix ** place) % radix);
    if (bits > 1 && digits.every((digit) => digit < 2)) {
      return digits.reduceRight((number, digit) => number * 2 + digit, 0);
    }
    return digits
      .reverse()
      .map((digit) => states[digit] ?? "")
      .join("");
  }

  /** A whole number of `width` bits. */
  private static whole(value: number, width: number, room: Room): string {
    if (width < HEXADECIMAL) {
      return String(value);
    }
    const hexadecimal = `0x${value
      .toString(16)
      .toUpperCase()
      .padStart(Math.ceil(width / 4), "0")}`;
    return room === "sheet" ? hexadecimal : `${String(value)} (${hexadecimal})`;
  }
}
