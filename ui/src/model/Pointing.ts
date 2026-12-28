/** What the pointer does on the sheet: pan, zoom, place, route, select and drag. */

import { Connectivity } from "./Connectivity";
import type { Component } from "./Design";
import type { Editing } from "./Editing";
import { Fields } from "./Fields";
import { Geometry, type Point, type Segment } from "./Geometry";
import { Gestures, type Drag, type Grip } from "./Gesture";
import { Keys } from "./Keys";
import { Moving } from "./Moving";
import { Offers } from "./Offered";
import { Reach } from "./Reach";
import { Reachable } from "./Reachable";
import { Shelves } from "./Shelf";
import type { Results } from "./Results";
import type { Sheet } from "./Sheet";
import { Sliding } from "./Sliding";
import type { Store } from "./Store";
import { Tying, type Tie } from "./Tying";
import { TOOLS, type Tool } from "./Tool";
import type { Viewport } from "./Viewport";

/** Milliseconds within which a second press on an element is a double one. */
const DOUBLE = 400;

/** Said when a wire is given up with a piece of it in the drawing. */
const LEFT = "The wire stays in the drawing, open at its end.";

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

  /** Where a curve is asked for. */
  private readonly results: Results;
  /** Where a press with Control held went down, until it moves away. */
  private looking: Point | undefined;

  /** The time in milliseconds. */
  private readonly now: () => number;
  /** The element last pressed, and when. */
  private last: { readonly key: string; readonly time: number } | undefined;

  /** The pointer over the state in `store`, which tells the time by `now`. */
  public constructor(store: Store, editing: Editing, results: Results, now: () => number = () => performance.now()) {
    this.store = store;
    this.editing = editing;
    this.results = results;
    this.now = now;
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
    this.looking = press.button === 0 && press.control ? press.screen : undefined;
    if (press.button === 1 || (press.button === 0 && press.control)) {
      this.store.set({ gesture: { kind: "pan", last: press.screen } });
      return;
    }
    if (this.store.get().menu !== undefined) {
      this.store.set({ menu: undefined });
      return;
    }
    if (press.button === 2) {
      this.menu(sheet, press.screen, tab.viewport.world(press.screen));
      return;
    }
    if (press.button !== 0) {
      return;
    }
    const at = tab.viewport.grid(press.screen);
    const { tool } = this.store.get();
    this.store.set({ naming: undefined });
    switch (tool.kind) {
      case "select":
        this.grab(sheet, tab.viewport, press);
        break;
      case "place":
        this.place(sheet, tool, at);
        break;
      case "wire":
        if (tool.offer === undefined) {
          this.route(sheet, tool, this.wireEnd(sheet, tab.viewport, press.screen));
        } else {
          this.accept();
        }
        break;
      case "ground":
        this.editing.apply(sheet.grounded(at));
        break;
      case "supply":
        this.editing.apply(sheet.labelled(at, tool.supply.label));
        break;
      case "label": {
        const laid = sheet.labelled(at, sheet.nextLabel());
        this.editing.apply(laid);
        this.name(laid.keys[0]);
        this.store.set({ tool: TOOLS.select });
        break;
      }
      case "probe":
        this.probe(sheet, tab.viewport, tab.viewport.world(press.screen));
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
    const { gesture, tool, menu } = this.store.get();
    if (menu !== undefined) {
      return;
    }
    if (gesture?.kind === "pan") {
      const viewport = tab.viewport.panned(Geometry.between(gesture.last, screen));
      this.store.update({ viewport });
      this.store.set({ gesture: { kind: "pan", last: screen } });
      return;
    }
    const pointer = tab.viewport.grid(screen);
    const world = tab.viewport.world(screen);
    const routes = tool.kind === "wire" || tool.kind === "select";
    const reach = Reach.connector(tab.viewport);
    const onConnector = routes && sheet.connectorAt(world, reach, tool.kind === "wire") !== undefined;
    this.store.set({ pointer, world, onConnector });
    if (gesture?.kind === "box") {
      this.store.set({ gesture: { ...gesture, to: world } });
      return;
    }
    const drag = Gestures.drag(gesture);
    if (drag !== undefined && Gestures.started(drag, screen)) {
      this.drag(sheet, tab.viewport, drag, world);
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
    const looking = this.looking;
    this.looking = undefined;
    if (looking !== undefined && Geometry.same(looking, screen)) {
      this.results.plotAt(tab.viewport, tab.viewport.world(screen));
      return;
    }
    const at = tab.viewport.grid(screen);
    if (tool.kind === "place" && dragging) {
      this.place(sheet, tool, at);
      this.store.set({ tool: TOOLS.select });
      return;
    }
    if (tool.kind === "wire" && gesture === undefined && tool.from !== undefined && tool.offer === undefined) {
      const end = this.wireEnd(sheet, tab.viewport, screen);
      if (!Geometry.same(tool.from, end) && sheet.isJoint(end)) {
        this.route(sheet, tool, end);
      }
      return;
    }
    if (gesture?.kind === "move" && Gestures.moved(gesture)) {
      this.editing.shift(gesture.by);
    } else if (gesture?.kind === "slide") {
      if (Gestures.moved(gesture)) {
        this.editing.slide(gesture.wire, gesture.by);
      } else if (gesture.again && !gesture.dragged) {
        this.store.set({
          tool: { kind: "wire", from: Geometry.snap(...gesture.press.world), swapped: false, once: true },
        });
      }
    } else if (gesture?.kind === "reprobe" && gesture.to !== undefined) {
      const at = sheet.terminals().find((terminal) => terminal.id === gesture.to)?.at;
      const refused = at === undefined ? undefined : sheet.noCurrent(at);
      if (refused === undefined) {
        this.editing.apply(Fields.reattached(sheet, gesture.probe, gesture.to));
      } else {
        this.store.set({ notice: refused });
      }
    } else if (gesture?.kind === "box") {
      const kept = gesture.keeping ? [...tab.selection] : [];
      this.editing.select([...kept, ...sheet.enclosed(Gestures.box(gesture))]);
    }
  }

  /** The button went up anywhere, or the pointer was taken away: nothing is left in the hand. */
  public release(): void {
    this.store.set({ gesture: undefined, dragging: false });
  }

  /** The pointer leaves the sheet. */
  public leave(): void {
    this.store.set({ pointer: undefined, world: undefined, onConnector: false });
  }

  /** Escape: the menu is closed, else the drag or route dropped, else the tool, else the selection. */
  public cancel(): void {
    const { tool, menu, gesture } = this.store.get();
    const left = menu === undefined && gesture === undefined && !(tool.kind === "wire" && tool.offer !== undefined);
    if (menu !== undefined) {
      this.store.set({ menu: undefined });
    } else if (gesture !== undefined) {
      this.store.set({ gesture: undefined });
    } else if (tool.kind === "wire" && tool.offer !== undefined) {
      this.store.set({ tool: { ...tool, offer: undefined } });
    } else if (tool.kind === "wire" && tool.from !== undefined && tool.once !== true) {
      this.store.set({ tool: TOOLS.wire });
    } else if (tool.kind !== "select") {
      this.store.set({ tool: TOOLS.select, dragging: false });
    } else {
      this.editing.select([]);
    }
    if (left && this.leaves(tool)) {
      this.store.set({ notice: LEFT });
    }
  }

  /**
   * Takes `tool` in hand, from the palette or a button. A wire in hand that the new tool does not carry is not left
   * loose in silence: for a part that cannot join it the piece laid goes back, for another tool it stays and that is
   * said. `dragging` is for a press of the pointer that may carry the part to the sheet.
   */
  public hold(tool: Tool, dragging = false): void {
    const held = this.store.get().tool;
    const sheet = this.store.sheet();
    const from = held.kind === "wire" ? held.from : undefined;
    let notice: string | undefined;
    if (sheet !== undefined && from !== undefined && tool.kind === "place" && tool.tie === undefined) {
      notice = this.withdraw(sheet, held, from, tool.part);
    } else if (!(tool.kind === "place" && tool.tie !== undefined) && this.leaves(held)) {
      notice = LEFT;
    }
    this.store.set({ tool, dragging, ...(notice === undefined ? {} : { notice }) });
  }

  /** Takes back the wire that `part` cannot join, and what to say of it. */
  private withdraw(sheet: Sheet, held: Tool, from: Point, part: string): string | undefined {
    const type = Reachable.sideAt(sheet, from)?.type;
    const title = sheet.catalog.part(part)?.title;
    if (type === undefined || title === undefined) {
      return this.leaves(held) ? LEFT : undefined;
    }
    if (held.kind === "wire" && held.laid === true) {
      this.editing.undo();
    }
    return `${title} does not join a ${type.title.toLowerCase()} wire: the wire was taken back.`;
  }

  /** Whether giving up `tool` leaves a piece of wire behind. */
  private leaves(tool: Tool): boolean {
    if (tool.kind === "place") {
      return tool.tie?.laid === true;
    }
    return tool.kind === "wire" && tool.from !== undefined && tool.laid === true;
  }

  /** Places the converter in view with its two wires, as one step with the wire that led to it. */
  public accept(): boolean {
    const { tool } = this.store.get();
    const sheet = this.store.sheet();
    if (tool.kind !== "wire" || tool.offer === undefined || sheet === undefined) {
      return false;
    }
    const converted = tool.offer.over === sheet.design ? Offers.current(tool.offer) : undefined;
    if (converted !== undefined) {
      this.editing.change(converted.design, converted.keys, tool.laid === true);
      this.remember(converted.component.part);
    }
    this.store.set({ tool: tool.once === true ? TOOLS.select : TOOLS.wire });
    return true;
  }

  /** Shows the next converter of the pair; answers whether one is in view. */
  public another(): boolean {
    const { tool } = this.store.get();
    if (tool.kind !== "wire" || tool.offer === undefined) {
      return false;
    }
    this.store.set({ tool: { ...tool, offer: Offers.next(tool.offer) } });
    return true;
  }

  /** The right button: it drops a wire being drawn, else it opens the menu of what is under it or in hand. */
  private menu(sheet: Sheet, screen: Point, world: Point): void {
    const { tool } = this.store.get();
    if (tool.kind === "wire" || tool.kind === "label" || tool.kind === "probe") {
      this.cancel();
      return;
    }
    const viewport = this.store.tab()?.viewport;
    const hit = sheet.elementAt(world, viewport === undefined ? undefined : Reach.wire(viewport));
    if (tool.kind === "select" && hit === undefined) {
      this.editing.select([]);
    } else if (tool.kind === "select" && hit !== undefined && this.store.tab()?.selection.has(hit) !== true) {
      this.editing.select([hit]);
    }
    this.store.set({ menu: screen, gesture: undefined });
  }

  /** The point a wire is taken to at a place of the screen: a terminal or mark within reach, else the grid. */
  private wireEnd(sheet: Sheet, viewport: Viewport, screen: Point): Point {
    const reach = Reach.connector(viewport);
    return sheet.connectorAt(viewport.world(screen), reach, true) ?? viewport.grid(screen);
  }

  /** A press with the select tool: routes from a terminal, else takes an element or starts a box. */
  private grab(sheet: Sheet, viewport: Viewport, press: Press): void {
    const tab = this.store.tab();
    if (tab === undefined) {
      return;
    }
    const world = viewport.world(press.screen);
    const connector = sheet.connectorAt(world, Reach.connector(viewport));
    const hit = sheet.elementAt(world, Reach.wire(viewport));
    const probe = hit?.startsWith(Keys.probe({ id: "", name: "", measures: "voltage" })) === true;
    if (connector !== undefined && !press.shift && !probe) {
      this.store.set({ tool: { kind: "wire", from: connector, swapped: false, once: true } });
      return;
    }
    if (hit === undefined) {
      this.store.set({ gesture: { kind: "box", from: world, to: world, keeping: press.shift } });
      if (!press.shift) {
        this.editing.select([]);
      }
      return;
    }
    if (press.shift) {
      const others = [...tab.selection].filter((key) => key !== hit);
      this.editing.select(tab.selection.has(hit) ? others : [...others, hit]);
      return;
    }
    this.take(sheet, hit, { screen: press.screen, world });
  }

  /** A press on an element: what a drag of it will do, and on a second press where the keys go. */
  private take(sheet: Sheet, hit: string, press: Grip): void {
    const selection = this.store.tab()?.selection ?? new Set<string>();
    const time = this.now();
    const soon = this.last !== undefined && this.last.key === hit && time - this.last.time <= DOUBLE;
    this.last = { key: hit, time };
    const wire = Keys.wireOf(hit);
    if (wire !== undefined) {
      const again = !soon && this.isNetSelected(sheet, wire);
      this.editing.select([hit]);
      this.store.set({ gesture: { kind: "slide", wire, again, ...Gestures.pressed(press) } });
      return;
    }
    const alone = !selection.has(hit) || selection.size === 1;
    if (!selection.has(hit)) {
      this.editing.select([hit]);
    }
    if (soon) {
      this.name(hit);
    }
    const probe = sheet.design.probes.find((each) => Keys.probe(each) === hit && each.measures === "current");
    const tip = probe === undefined ? undefined : sheet.probeAt(probe);
    if (probe !== undefined && tip !== undefined && alone) {
      const offset = Geometry.between(tip, press.world);
      const gesture = { kind: "reprobe", probe: probe.name, press, offset, to: undefined, dragged: false } as const;
      this.store.set({ gesture });
      return;
    }
    this.store.set({ gesture: { kind: "move", ...Gestures.pressed(press) } });
  }

  /** Hands the keys to the first field of an element. */
  private name(key: string | undefined): void {
    this.store.set({ naming: key === undefined ? undefined : { key } });
  }

  /** Whether the net of `wire` is what is selected, and it alone. */
  private isNetSelected(sheet: Sheet, wire: Segment): boolean {
    const selection = this.store.tab()?.selection;
    const [only] = selection?.size === 1 ? selection : [];
    const chosen = only === undefined ? undefined : Keys.wireOf(only);
    if (chosen === undefined) {
      return false;
    }
    const nets = Connectivity.of(sheet);
    return nets.netOfWire(chosen) === nets.netOfWire(wire);
  }

  /** A drag goes on: what is dragged follows the pointer where it may go, and stays where it last could. */
  private drag(sheet: Sheet, viewport: Viewport, gesture: Drag, world: Point): void {
    if (gesture.kind === "reprobe") {
      const tip = Geometry.between(gesture.offset, world);
      const to = sheet.terminalNear(tip, Reach.terminal(viewport))?.id;
      this.store.set({ gesture: { ...gesture, to, dragged: true } });
      return;
    }
    const by = Gestures.step(gesture.press, world);
    if (Geometry.same(by, gesture.tried) && gesture.dragged) {
      return;
    }
    const allowed = Geometry.same(by, [0, 0]) || this.allows(sheet, gesture, by);
    const kept = allowed ? by : gesture.by;
    this.store.set({ gesture: { ...gesture, by: kept, tried: by, blocked: !allowed, dragged: true } });
  }

  /** Whether what is dragged may go by `by`. */
  private allows(sheet: Sheet, gesture: Extract<Drag, { kind: "move" | "slide" }>, by: Point): boolean {
    if (gesture.kind === "slide") {
      return new Sliding(sheet, gesture.wire, by).apply() !== undefined;
    }
    const selection = this.store.tab()?.selection ?? new Set<string>();
    return Moving.shifting(sheet, selection, by) !== undefined;
  }

  /** Lays the part in hand, unless the same one lies there. */
  private place(sheet: Sheet, tool: Extract<Tool, { kind: "place" }>, at: Point): void {
    const part = sheet.catalog.part(tool.part);
    if (part === undefined) {
      return;
    }
    if (tool.tie !== undefined) {
      this.tied(sheet, tool, tool.tie, at);
      return;
    }
    const edited = sheet.place(part, at, tool);
    this.store.set({ notice: edited === undefined ? `There is a ${part.title} lying there already.` : undefined });
    this.editing.apply(edited);
    if (edited !== undefined) {
      this.remember(part.id);
    }
  }

  /** Lays the part in hand with its terminal at `at` and ends the wire there. */
  private tied(sheet: Sheet, tool: Extract<Tool, { kind: "place" }>, tie: Tie, at: Point): void {
    const part = sheet.catalog.part(tool.part);
    const component = part === undefined ? undefined : Tying.component(sheet, part, tie, at, tool);
    if (tie.through === true && component !== undefined) {
      this.reached(sheet, component, tie);
      return;
    }
    const edited = component === undefined ? undefined : Tying.placed(sheet, component, tie);
    if (edited === undefined) {
      this.store.set({ notice: "Not there: it would join or part nets." });
      return;
    }
    this.store.set({ notice: undefined, tool: TOOLS.select });
    this.editing.change(edited.design, edited.keys, tie.laid);
    this.remember(tool.part);
  }

  /** Lays a part the wire reaches through a converter and offers it, as a wire ended on the terminal would. */
  private reached(sheet: Sheet, component: Component, tie: Tie): void {
    const laid = Tying.laid(sheet, component, tie);
    if (laid === undefined || !this.editing.change(laid.edited.design, laid.edited.keys, tie.laid)) {
      this.store.set({ notice: "Not there: it would join or part nets." });
      return;
    }
    this.remember(component.part);
    // The wire stays in hand, its step the part's: the converter and its wires are one Undo with it.
    const wire = { kind: "wire", from: tie.from, swapped: false, once: true, laid: true } as const;
    this.store.set({ tool: wire, notice: undefined });
    const now = this.store.sheet();
    if (now !== undefined) {
      this.offered(now, wire, tie.from, laid.end);
    }
  }

  /** Keeps a part that was placed among the last ones. */
  private remember(part: string): void {
    this.store.set({ shelf: Shelves.placed(this.store.get().shelf, part) });
  }

  /** A click while routing: starts, turns or ends the wire. The pieces of one wire are one step to undo. */
  private route(sheet: Sheet, tool: Extract<Tool, { kind: "wire" }>, at: Point): void {
    if (tool.from === undefined) {
      this.store.set({ tool: { ...tool, from: at } });
      return;
    }
    const ends = Geometry.same(tool.from, at) || sheet.isJoint(at);
    if (ends && this.offered(sheet, tool, tool.from, at)) {
      return;
    }
    const legs = Geometry.same(tool.from, at) ? [] : sheet.route(tool.from, at, tool.swapped);
    if (legs.length > 0 && !this.editing.change(sheet.wired(legs), undefined, tool.laid === true)) {
      return;
    }
    if (ends) {
      this.store.set({ tool: tool.once === true ? TOOLS.select : TOOLS.wire });
    } else {
      this.store.set({ tool: { ...tool, from: at, laid: tool.laid === true || legs.length > 0 } });
    }
  }

  /** Shows the converter where the wire ends on what it cannot join by itself; answers whether it did. */
  private offered(sheet: Sheet, tool: Extract<Tool, { kind: "wire" }>, from: Point, at: Point): boolean {
    const offer = Offers.at(sheet, from, at);
    if (offer === undefined) {
      return false;
    }
    if (offer.choices.length === 0) {
      this.store.set({
        notice: "A converter goes between these: there is no room for one here. Move the parts apart.",
      });
    } else {
      this.store.set({ tool: { ...tool, offer }, notice: undefined });
    }
    return true;
  }

  /** A probe on what is aimed at, then back to select with its name at hand; its curve shows at once. */
  private probe(sheet: Sheet, viewport: Viewport, world: Point): void {
    const target = Reach.probe(sheet, viewport, world);
    const edited = target === undefined ? undefined : sheet.probed(target.at);
    if (edited !== undefined) {
      this.editing.apply(edited);
      this.name(edited.keys[0]);
      this.store.set({ tool: TOOLS.select });
      const laid = edited.design.probes.filter((each) => !sheet.design.probes.includes(each));
      this.results.probed(laid);
    }
  }
}
