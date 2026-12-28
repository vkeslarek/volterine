/** What a wire in hand lights: every terminal and wire with what ending the wire there would do. */

import { Connectivity } from "./Connectivity";
import type { Point, Segment } from "./Geometry";
import { Reachable, type Verdict } from "./Reachable";
import type { Sheet } from "./Sheet";

/** A terminal and what ending on it does. */
export interface LitTerminal {
  readonly id: string;
  readonly at: Point;
  readonly kind: Verdict["kind"];
}

/** A wire and what ending on it does. */
export interface LitWire {
  readonly wire: Segment;
  readonly kind: Verdict["kind"];
}

/** What is lit, the net the wire began on left as it is. */
export interface Lit {
  readonly terminals: readonly LitTerminal[];
  readonly wires: readonly LitWire[];
}

/** Lighting a sheet for a wire. */
export class Lighting {
  /** The sheet as lit for the wire begun at `from`. */
  public static of(sheet: Sheet, from: Point): Lit {
    const nets = Connectivity.of(sheet);
    const own = nets.netAt(from);
    const reachable = new Reachable(sheet, from);
    // A net is judged once, at any of its points.
    const judged = new Map<string, Verdict["kind"]>();
    const kind = (net: string, at: Point): Verdict["kind"] => {
      const found = judged.get(net) ?? reachable.at(at).kind;
      judged.set(net, found);
      return found;
    };
    const terminals = sheet.terminals().flatMap(({ id, at }): LitTerminal[] => {
      const net = nets.netOfTerminal(id) ?? "";
      return net === own ? [] : [{ id, at, kind: kind(net, at) }];
    });
    const wires = sheet.design.wires.flatMap((wire): LitWire[] => {
      const net = nets.netOfWire(wire);
      return net === own ? [] : [{ wire, kind: kind(net, [wire[0], wire[1]]) }];
    });
    return { terminals, wires };
  }
}
