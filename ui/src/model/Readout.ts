/** What the sheet and the panel say of the nets: which are ground, what a net is called, what the keys do now. */

import { Connectivity } from "./Connectivity";
import type { Box, Point, Segment } from "./Geometry";
import { Keys, type Selection } from "./Keys";
import { NetTypes } from "./NetTypes";
import { Offers } from "./Offered";
import type { Tool } from "./Tool";
import type { WireType } from "./WireTypes";
import type { Sheet } from "./Sheet";
import type { Gesture } from "./Gesture";
import { States, type State } from "./State";

/** A wire and how it is to be drawn. */
export interface WireMark {
  readonly wire: Segment;
  /** `ground` for a wire of the reference net, `net` for one of the selected net, `selected` for the piece itself. */
  readonly state: string;
  /** Its type; none for a wire that reaches no terminal. */
  readonly type: WireType | undefined;
  /** The bits it carries. */
  readonly width: number;
}

/** The bits of a bus, written once on it. */
export interface BusMark {
  readonly at: Point;
  readonly width: number;
  readonly type: WireType;
}

/** What is known of the net of a selected wire. */
export interface NetFacts {
  /** The name its labels give; empty without one. */
  readonly name: string;
  readonly ground: boolean;
  readonly labelled: boolean;
  readonly terminals: readonly string[];
  /** The title of its type of wire; none for a net with nothing on it that has one. */
  readonly type: string | undefined;
}

/** Readings of nets. */
export class Readout {
  /** What the panel calls a selection that has no panel of its own. */
  public static kind(selection: ReadonlySet<string>): string {
    const [only = ""] = selection;
    const kind = only.split(":")[0] ?? "";
    return selection.size === 1 ? kind.charAt(0).toUpperCase() + kind.slice(1) : `${String(selection.size)} elements`;
  }

  /** What each probe reads, by its name, where its wire carries no current: a value rather than a voltage. */
  public static probes(sheet: Sheet): ReadonlyMap<string, string> {
    const types = NetTypes.of(sheet);
    return new Map(
      sheet.design.probes.flatMap((probe): [string, string][] => {
        const at = sheet.probeAt(probe);
        const type = at === undefined ? undefined : types.at(at);
        return type?.probe.current === false ? [[probe.name, "value"]] : [];
      }),
    );
  }

  /** Every wire with how it is drawn. */
  public static wires(sheet: Sheet, selection: Selection): WireMark[] {
    const nets = Connectivity.of(sheet);
    const chosen = new Set(
      [...selection].flatMap((key) => {
        const wire = Keys.wireOf(key);
        return wire === undefined ? [] : [nets.netOfWire(wire)];
      }),
    );
    const alone = selection.size === 1;
    return sheet.design.wires.map((wire) => {
      const net = nets.netOfWire(wire);
      const type = NetTypes.of(sheet).typeOf(net);
      const states = [
        type === undefined ? "loose" : "",
        nets.isGround(net) ? "ground" : "",
        alone && chosen.has(net) ? "net" : "",
        selection.has(Keys.wire(wire)) ? "selected" : "",
      ];
      const width = NetTypes.of(sheet).widthOf(net);
      return { wire, state: states.filter(Boolean).join(" "), type, width };
    });
  }

  /** The width of each bus, on the longest of its wires. */
  public static buses(sheet: Sheet): BusMark[] {
    const nets = Connectivity.of(sheet);
    const types = NetTypes.of(sheet);
    const longest = new Map<string, Segment>();
    const length = ([x1, y1, x2, y2]: Segment): number => Math.abs(x2 - x1) + Math.abs(y2 - y1);
    for (const wire of sheet.design.wires) {
      const net = nets.netOfWire(wire);
      const found = longest.get(net);
      if (types.widthOf(net) > 1 && (found === undefined || length(wire) > length(found))) {
        longest.set(net, wire);
      }
    }
    return [...longest].flatMap(([net, [x1, y1, x2, y2]]) => {
      const type = types.typeOf(net);
      const at: Point = [(x1 + x2) / 2 + (x1 === x2 ? 0.6 : 0), (y1 + y2) / 2 - (x1 === x2 ? 0 : 0.6)];
      return type === undefined ? [] : [{ at, width: types.widthOf(net), type }];
    });
  }

  /** What the width written at `mark` covers. */
  public static busBox({ at: [x, y], width }: BusMark): Box {
    const half = String(width).length * 0.3 + 0.1;
    return [x - half, y - 0.45, x + half, y + 0.45];
  }

  /** The net of `wire`: its name is that of its labels, and none without one. */
  public static net(sheet: Sheet, wire: Segment): NetFacts {
    const nets = Connectivity.of(sheet);
    const net = nets.netOfWire(wire);
    const terminals = nets.terminalsOf(net);
    const label = sheet.design.labels.find((each) => nets.netAt(each.at) === net);
    const ground = nets.isGround(net);
    const name = ground ? "gnd" : (label?.name ?? "");
    const type = NetTypes.of(sheet).ofWire(wire)?.title;
    return { name, ground, labelled: label !== undefined, terminals, type };
  }

  /** What the keys and the pointer do now, short enough for one line of the smallest window. */
  public static hint(state: State): string {
    const { tool, menu, gesture } = state;
    if (menu !== undefined) {
      return "Choose in the menu · Esc closes";
    }
    if (gesture?.kind === "move" || gesture?.kind === "slide") {
      return Readout.dragHint(gesture);
    }
    if (gesture?.kind === "reprobe") {
      return "Release on a terminal to probe it · Esc leaves it";
    }
    switch (tool.kind) {
      case "place":
        return tool.tie === undefined
          ? "Click to place · R turn · X Y flip · Esc stop"
          : "Click to place it on the wire";
      case "paste":
        return "Click to paste · Esc drop";
      case "wire":
        return Readout.wireHint(state, tool);
      case "probe":
        return "Click a terminal (current) or a wire (voltage) · Esc stop";
      case "ground":
      case "supply":
      case "label":
        return "Click to place · Esc stop";
      case "select":
        return Readout.selectionHint(state);
    }
  }

  /** The hint of the wire tool: one thing to do, or the converter in view with its values. */
  private static wireHint(state: State, tool: Extract<Tool, { kind: "wire" }>): string {
    if (tool.offer !== undefined && state.catalog !== undefined) {
      return Offers.said(state.catalog, tool.offer);
    }
    return tool.from === undefined ? "Click where the wire starts" : "Click to end or turn";
  }

  /** The hint of a drag of parts, marks or a wire. */
  private static dragHint(gesture: Extract<Gesture, { kind: "move" | "slide" }>): string {
    if (gesture.blocked) {
      return "Not there: it would join or part nets";
    }
    return gesture.kind === "move" ? "Release to drop · R turn · X Y flip" : "Drag to tidy: the wire stays connected";
  }

  /** The hint of the select tool. */
  private static selectionHint(state: State): string {
    const selection = States.active(state)?.selection ?? new Set<string>();
    const [first] = selection;
    if (first === undefined) {
      return "Click to select · a terminal starts a wire · drag boxes · F fits";
    }
    if (selection.size === 1 && Keys.wireOf(first) !== undefined) {
      return "Drag tidies · click again to wire · Del disconnects";
    }
    return "Drag moves · R turn · X Y flip · Ctrl+D copy · Del delete";
  }
}
