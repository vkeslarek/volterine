/**
 * The analog wires in the colour of their voltage, while a live run is in front: one scale for the sheet, ground
 * neutral, positive and negative apart.
 */

import { Connectivity } from "./Connectivity";
import type { Design } from "./Design";
import type { Selection } from "./Keys";
import { NetTypes } from "./NetTypes";
import { Operating, type OperatingResult } from "./Operating";
import type { Sheet } from "./Sheet";
import { WireLevels } from "./WireLevels";

/** One wire drawn in the colour of its voltage: how far up the scale, in eighths, below zero when negative. */
export interface VoltWire {
  readonly key: string;
  readonly step: number;
  readonly d: string;
}

/** The scale of one drawing as it stands: its reach, and the looks in a row that asked for another. */
export interface VoltRange {
  readonly most: number;
  readonly over: number;
  readonly under: number;
}

/** What the sheet shows of the voltages. */
export interface Volts {
  readonly wires: readonly VoltWire[];
  /** The voltage at the ends of the scale; absent while there is none. */
  readonly most: number | undefined;
}

/** The steps of the scale on each side of zero. */
export const VOLT_STEPS = 8;

/** The looks in a row that must ask for a longer scale, and for a shorter one, before it changes. */
const LONGER = 3;
const SHORTER = 20;
/** The share of the voltages the scale reaches: what is further, a spike, takes the end of it. */
const HELD = 0.98;
/** The ends a scale may have, in each decade: close enough that the highest voltage comes near the end. */
const ENDS = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];

/** The colours of the voltages. */
export class VoltColours {
  /** The scale of each drawing, kept from look to look. */
  private static readonly ranges = new WeakMap<Design, { live: object; range: VoltRange }>();

  /**
   * The scale after a look that saw `values`, from `before`: it reaches all but the very highest, and changes only once
   * several looks in a row ask for it, so that it neither follows a spike nor breathes.
   */
  public static next(before: VoltRange | undefined, values: readonly number[]): VoltRange | undefined {
    const sizes = values.map(Math.abs).sort((one, other) => one - other);
    const high = sizes[Math.max(0, Math.ceil(sizes.length * HELD) - 1)] ?? 0;
    if (high < 1e-6) {
      return before;
    }
    const asked = VoltColours.end(high);
    if (before === undefined) {
      return { most: asked, over: 0, under: 0 };
    }
    const over = asked > before.most ? before.over + 1 : 0;
    const under = asked < before.most / 2 ? before.under + 1 : 0;
    const moves = over >= LONGER || under >= SHORTER;
    return moves ? { most: asked, over: 0, under: 0 } : { most: before.most, over, under };
  }

  /** The end of the scale that holds `high`, a positive voltage. */
  private static end(high: number): number {
    const decade = 10 ** Math.floor(Math.log10(high));
    const end = ENDS.find((each) => each * decade >= high * (1 - 1e-9)) ?? 10;
    return Number((end * decade).toPrecision(2));
  }

  /** The step of the scale of `value`, whose end is `most`: none of it is drawn as ground. */
  public static step(value: number, most: number): number {
    const size = Math.min(VOLT_STEPS, Math.round((Math.abs(value) / most) * VOLT_STEPS));
    return value < 0 && size > 0 ? -size : size;
  }

  /** The electrical wires of the drawing in the colours of the moment; nothing once it changed since the run. */
  public static of(sheet: Sheet, moment: OperatingResult["moment"], selection: Selection): Volts {
    if (moment === undefined || moment.stale) {
      return { wires: [], most: undefined };
    }
    const types = NetTypes.of(sheet);
    const electrical = (net: string) => types.typeOf(net)?.line === "wire-electrical";
    const nets = Connectivity.of(sheet);
    const held = Operating.moment(sheet, moment);
    const values = [...held].filter(([net]) => electrical(net)).map(([, value]) => value);
    let kept = VoltColours.ranges.get(sheet.design);
    if (kept?.live !== moment) {
      const range = VoltColours.next(kept?.range, values);
      kept = range === undefined ? undefined : { live: moment, range };
      if (kept !== undefined) {
        VoltColours.ranges.set(sheet.design, kept);
      }
    }
    const most = kept?.range.most;
    if (most === undefined) {
      return { wires: [], most };
    }
    const wires = WireLevels.wires(sheet).flatMap(({ key, net, chosen, d }): VoltWire[] => {
      const value = nets.isGround(net) ? 0 : held.get(net);
      const drawn = value !== undefined && electrical(net) && !selection.has(chosen);
      return drawn ? [{ key, step: VoltColours.step(value, most), d }] : [];
    });
    return { wires, most };
  }
}
