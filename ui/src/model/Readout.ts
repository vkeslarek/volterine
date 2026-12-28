/** What the sheet and the panel say of the nets: which are ground, what a net is called, what the keys do now. */

import type { Net } from "./Answers";
import { Connectivity } from "./Connectivity";
import type { Probe } from "./Design";
import type { Segment } from "./Geometry";
import { Keys, type Selection } from "./Keys";
import type { Sheet } from "./Sheet";
import { States, type State } from "./State";

/** A wire and how it is to be drawn. */
export interface WireMark {
  readonly wire: Segment;
  /** `ground` for a wire of the reference net, `net` for one of the selected net, `selected` for the piece itself. */
  readonly state: string;
}

/** What is known of the net of a selected wire. */
export interface NetFacts {
  /** The name its labels give, else the one the generated source gives it. */
  readonly name: string;
  readonly ground: boolean;
  readonly labelled: boolean;
  readonly terminals: readonly string[];
}

/** Readings of nets. */
export class Readout {
  /** What the panel calls a selection that has no panel of its own. */
  public static kind(selection: ReadonlySet<string>): string {
    const [only = ""] = selection;
    const kind = only.split(":")[0] ?? "";
    return selection.size === 1 ? kind.charAt(0).toUpperCase() + kind.slice(1) : `${String(selection.size)} elements`;
  }

  /** Every wire with how it is drawn. */
  public static wires(sheet: Sheet, selection: Selection): WireMark[] {
    const nets = new Connectivity(sheet);
    const chosen = new Set(
      [...selection].flatMap((key) => {
        const wire = Keys.wireOf(key);
        return wire === undefined ? [] : [nets.netOfWire(wire)];
      }),
    );
    const alone = selection.size === 1;
    return sheet.design.wires.map((wire) => {
      const net = nets.netOfWire(wire);
      const states = [
        nets.isGround(net) ? "ground" : "",
        alone && chosen.has(net) ? "net" : "",
        selection.has(Keys.wire(wire)) ? "selected" : "",
      ];
      return { wire, state: states.filter(Boolean).join(" ") };
    });
  }

  /** The net of `wire`, with the name `analyzed` gives it when no label does. */
  public static net(sheet: Sheet, wire: Segment, analyzed: readonly Net[]): NetFacts {
    const nets = new Connectivity(sheet);
    const net = nets.netOfWire(wire);
    const terminals = nets.terminalsOf(net);
    const label = sheet.design.labels.find((each) => nets.netAt(each.at) === net);
    const ground = nets.isGround(net);
    const given = analyzed.find((each) => each.terminals.some((id) => terminals.includes(id)))?.name ?? "";
    const name = ground ? "gnd" : (label?.name ?? given);
    return { name, ground, labelled: label !== undefined, terminals };
  }

  /** Whether a probe reads the voltage of the ground net, which is always nought. */
  public static isOnGround(sheet: Sheet, probe: Probe): boolean {
    const nets = new Connectivity(sheet);
    return probe.measures === "voltage" && probe.at !== undefined && nets.isGround(nets.netAt(probe.at));
  }

  /** What the keys and the pointer do now. */
  public static hint(state: State): string {
    const { tool, menu, gesture } = state;
    if (menu !== undefined) {
      return "Choose in the menu · Esc closes it";
    }
    if (gesture?.kind === "move") {
      return "Release to drop · R turns · X flips top to bottom · Y flips left to right";
    }
    if (gesture?.kind === "slide") {
      return gesture.blocked
        ? "Not there: it would join or part nets · release keeps the last place"
        : "Drag to tidy this piece of wire: it stays connected · release to drop";
    }
    switch (tool.kind) {
      case "place":
        return "Click to place · R turns · X flips top to bottom · Y flips left to right · right click: menu · Esc stops";
      case "paste":
        return "Click to paste · Esc drops";
      case "wire":
        return tool.from === undefined
          ? "Click where the wire starts · Esc stops"
          : "Click a terminal or wire to end, else fix a corner · Space: other leg first · Esc or right click drops";
      case "ground":
      case "supply":
      case "label":
      case "probe":
        return "Click to place · Esc stops";
      case "select":
        return Readout.selectionHint(state);
    }
  }

  /** The hint of the select tool. */
  private static selectionHint(state: State): string {
    const selection = States.active(state)?.selection ?? new Set<string>();
    const [first] = selection;
    if (first === undefined) {
      return "Click to select · click a terminal to wire · drag empty sheet to box · wheel zooms · F fits";
    }
    if (selection.size === 1 && Keys.wireOf(first) !== undefined) {
      return "Drag tidies, stays connected · click again starts a wire here · Del disconnects this piece";
    }
    return "Drag moves · R turns · X flips top to bottom · Y flips left to right · Ctrl+D duplicates · Del deletes";
  }
}
