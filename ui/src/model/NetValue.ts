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
    const state = wire.type.states?.[Math.round(value)];
    if (state !== undefined) {
      return state;
    }
    if (wire.type.whole === true && Number.isFinite(value)) {
      return NetValue.whole(Math.round(value), wire.width, room);
    }
    // What is left of a solver's nought is nought.
    return Quantity.written(Math.abs(value) < 1e-9 ? 0 : value, wire.type.probe.unit, digits);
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
