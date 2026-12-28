/** What the pointer does on the sheet: pan, zoom, place, route, select and drag. */

import type { Editing } from "./Editing";
import { Geometry, type Point } from "./Geometry";
import { Gestures } from "./Gesture";
import { Keys } from "./Keys";
import type { Sheet } from "./Sheet";
import type { Store } from "./Store";
import { TOOLS, type Tool } from "./Tool";
import { WireRoute } from "./Wires";

/** A button press. */
export interface Press {
  readonly screen: Point;
  readonly button: number;
  readonly control: boolean;
  readonly shift: boolean;
}

/** The pointer on the sheet. */
export class Pointing {
  /** Where the state is. */
  private readonly store: Store;
  /** How the drawing is changed. */
  private readonly editing: Editing;

  /** The pointer over the state in `store`. */
  public constructor(store: Store, editing: Editing) {
    this.store = store;
    this.editing = editing;
  }

  /** The zoom changes by `factor` about the screen point. */
  public zoom(screen: Point, factor: number): void {
    const tab = this.store.tab();
    if (tab !== undefined) {
      this.store.update({ viewport: tab.viewport.zoomedAt(screen, factor) });
    }
  }

  /** A button goes down. */
  public down(press: Press): void {
    const tab = this.store.tab();
    const sheet = this.store.sheet();
    if (tab === undefined || sheet === undefined) {
      return;
    }
    if (press.button === 1 || (press.button === 0 && press.control)) {
      this.store.set({ gesture: { kind: "pan", last: press.screen } });
      return;
    }
    if (press.button === 2) {
      this.cancel();
      return;
    }
    if (press.button !== 0) {
      return;
    }
    const at = tab.viewport.grid(press.screen);
    const { tool } = this.store.get();
    switch (tool.kind) {
      case "select":
        this.grab(sheet, tab.viewport.world(press.screen), press.shift);
        break;
      case "place":
        this.place(sheet, tool, at);
        break;
      case "wire":
        this.route(sheet, tool, at);
        break;
      case "ground":
        this.editing.apply(sheet.grounded(at));
        break;
      case "supply":
        this.editing.apply(sheet.labelled(at, tool.supply.label));
        break;
      case "label":
        this.editing.apply(sheet.labelled(at, sheet.nextLabel()));
        this.store.set({ tool: TOOLS.select });
        break;
      case "probe":
        this.probe(sheet, at);
        break;
      case "paste":
        this.editing.drop(tool.fragment, at);
        break;
    }
  }

  /** The pointer moves. */
  public move(screen: Point): void {
    const tab = this.store.tab();
    const sheet = this.store.sheet();
    if (tab === undefined || sheet === undefined) {
      return;
    }
    const { gesture, tool } = this.store.get();
    if (gesture?.kind === "pan") {
      const viewport = tab.viewport.panned(Geometry.between(gesture.last, screen));
      this.store.update({ viewport });
      this.store.set({ gesture: { kind: "pan", last: screen } });
      return;
    }
    const pointer = tab.viewport.grid(screen);
    const world = tab.viewport.world(screen);
    const routes = tool.kind === "wire" || tool.kind === "select" || tool.kind === "probe";
    this.store.set({ pointer, onConnector: routes && sheet.connectorAt(world) !== undefined });
    if (gesture?.kind === "move") {
      this.store.set({ gesture: { ...gesture, by: Geometry.between(gesture.from, pointer) } });
    } else if (gesture?.kind === "box") {
      this.store.set({ gesture: { ...gesture, to: world } });
    }
  }

  /** The button goes up. */
  public up(screen: Point): void {
    const tab = this.store.tab();
    const sheet = this.store.sheet();
    if (tab === undefined || sheet === undefined) {
      return;
    }
    const { gesture, tool, dragging } = this.store.get();
    this.store.set({ gesture: undefined, dragging: false });
    const at = tab.viewport.grid(screen);
    if (tool.kind === "place" && dragging) {
      this.place(sheet, tool, at);
      this.store.set({ tool: TOOLS.select });
      return;
    }
    if (tool.kind === "wire" && gesture === undefined && tool.from !== undefined) {
      if (!Geometry.same(tool.from, at) && sheet.isJoint(at)) {
        this.route(sheet, tool, at);
      }
      return;
    }
    if (gesture?.kind === "move" && Gestures.moved(gesture)) {
      this.editing.shift(gesture.by);
    } else if (gesture?.kind === "box") {
      const kept = gesture.keeping ? [...tab.selection] : [];
      this.editing.select([...kept, ...sheet.enclosed(Gestures.box(gesture))]);
    }
  }

  /** The pointer leaves the sheet. */
  public leave(): void {
    this.store.set({ pointer: undefined, onConnector: false });
  }

  /** Right button or Escape: the route is dropped, else the tool, else the selection. */
  public cancel(): void {
    const { tool } = this.store.get();
    if (tool.kind === "wire" && tool.from !== undefined && tool.once !== true) {
      this.store.set({ tool: TOOLS.wire });
    } else if (tool.kind !== "select") {
      this.store.set({ tool: TOOLS.select, dragging: false });
    } else {
      this.store.set({ gesture: undefined });
      this.editing.select([]);
    }
  }

  /** A press with the select tool: routes from a terminal, else takes an element or starts a box. */
  private grab(sheet: Sheet, world: Point, shift: boolean): void {
    const tab = this.store.tab();
    if (tab === undefined) {
      return;
    }
    const connector = sheet.connectorAt(world);
    const hit = sheet.elementAt(world);
    if (connector !== undefined && !shift && hit?.startsWith(Keys.probe({ name: "", measures: "voltage" })) !== true) {
      this.store.set({ tool: { kind: "wire", from: connector, swapped: false, once: true } });
      return;
    }
    if (hit === undefined) {
      this.store.set({ gesture: { kind: "box", from: world, to: world, keeping: shift } });
      if (!shift) {
        this.editing.select([]);
      }
      return;
    }
    if (shift) {
      const others = [...tab.selection].filter((key) => key !== hit);
      this.editing.select(tab.selection.has(hit) ? others : [...others, hit]);
      return;
    }
    if (!tab.selection.has(hit)) {
      this.editing.select([hit]);
    }
    const from = Geometry.snap(world[0], world[1]);
    this.store.set({ gesture: { kind: "move", from, by: [0, 0] } });
  }

  /** Lays the part in hand. */
  private place(sheet: Sheet, tool: Extract<Tool, { kind: "place" }>, at: Point): void {
    const part = sheet.catalog.part(tool.part);
    if (part !== undefined) {
      this.editing.apply(sheet.place(part, at, tool));
    }
  }

  /** A click while routing: starts, turns or ends the wire. */
  private route(sheet: Sheet, tool: Extract<Tool, { kind: "wire" }>, at: Point): void {
    if (tool.from === undefined) {
      this.store.set({ tool: { ...tool, from: at } });
      return;
    }
    const ends = Geometry.same(tool.from, at) || sheet.isJoint(at);
    const legs = WireRoute.legs(tool.from, at, tool.swapped);
    if (legs.length > 0) {
      this.editing.change(sheet.wired(legs));
    }
    if (ends) {
      this.store.set({ tool: tool.once === true ? TOOLS.select : TOOLS.wire });
    } else {
      this.store.set({ tool: { ...tool, from: at } });
    }
  }

  /** A probe on a terminal or a wire, then back to select so its name is at hand. */
  private probe(sheet: Sheet, at: Point): void {
    const edited = sheet.probed(at);
    if (edited !== undefined) {
      this.editing.apply(edited);
      this.store.set({ tool: TOOLS.select });
    }
  }
}
