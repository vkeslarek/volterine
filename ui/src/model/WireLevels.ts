/** The digital wires of a drawing at the last row of a live run: which stand high and which low. */

import { Connectivity } from "./Connectivity";
import type { Design } from "./Design";
import { Keys, type Selection } from "./Keys";
import { Operating, type OperatingResult } from "./Operating";
import type { Sheet } from "./Sheet";
import { WireSet } from "./Wires";

/** One wire drawn in the colour of its level. */
export interface LevelWire {
  readonly key: string;
  readonly high: boolean;
  /** Its stroke. */
  readonly d: string;
}

/** A wire as a drawing has it, whatever it holds. */
interface Drawn {
  readonly key: string;
  readonly net: string;
  /** What the selection calls it. */
  readonly chosen: string;
  readonly d: string;
}

/** The levels of the wires. */
export class WireLevels {
  /** The wires of each drawing, worked out once. */
  private static readonly drawn = new WeakMap<Design, readonly Drawn[]>();

  /**
   * The wires of one bit that hold a 0 or a 1, none selected, which keeps its own look. Nothing once the drawing
   * changed since the run.
   */
  public static of(sheet: Sheet, moment: OperatingResult["moment"], selection: Selection): readonly LevelWire[] {
    if (moment === undefined || moment.stale) {
      return [];
    }
    // The signals of one bit; a bus has no one level.
    const bits = moment.readings.filter((reading) => reading.signal.bits === 1);
    if (bits.length === 0) {
      return [];
    }
    const held = Operating.moment(sheet, { ...moment, readings: bits });
    return WireLevels.wires(sheet).flatMap(({ key, net, chosen, d }): LevelWire[] => {
      const value = held.get(net);
      return (value === 0 || value === 1) && !selection.has(chosen) ? [{ key, high: value === 1, d }] : [];
    });
  }

  /** Every wire of the drawing. */
  private static wires(sheet: Sheet): readonly Drawn[] {
    let found = WireLevels.drawn.get(sheet.design);
    if (found === undefined) {
      const nets = Connectivity.of(sheet);
      const crossings = sheet.crossings();
      found = sheet.design.wires.map((wire) => ({
        key: wire.join(),
        net: nets.netOfWire(wire),
        chosen: Keys.wire(wire),
        d: WireSet.stroke(wire, crossings),
      }));
      WireLevels.drawn.set(sheet.design, found);
    }
    return found;
  }
}
