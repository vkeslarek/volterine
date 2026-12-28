/** What the sheet and the panel say of the nets: which are ground, what a net is called, what the keys do now. */

import { Connectivity } from "./Connectivity";
import type { Segment } from "./Geometry";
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
      return { wire, state: states.filter(Boolean).join(" "), type };
    });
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
          : "Click to place it on the wire · R turn · X Y flip · Esc stop";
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

  /** The hint of the wire tool, which names the converter in view. */
  private static wireHint(state: State, tool: Extract<Tool, { kind: "wire" }>): string {
    if (tool.offer !== undefined && state.catalog !== undefined) {
      const other = tool.offer.choices.length > 1 ? " · Tab: other converter" : "";
      return `Enter: place ${Offers.said(state.catalog, tool.offer)}${other} · Esc: back`;
    }
    return tool.from === undefined
      ? "Click where the wire starts · Esc stop"
      : "Click to end or turn · Space other leg · a part from the palette · Esc drop";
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
