/** The edits of the drawing in view, each one a step of its history. */

import { Geometry } from "./Geometry";
import { Joining } from "./Joining";
import { Offering } from "./Offering";
import type { Offer } from "./Answers";
import { Fragment } from "./Clipboard";
import type { Design, Probe } from "./Design";
import { Fields, type Naming } from "./Fields";
import type { Orientation, Point, Segment } from "./Geometry";
import { Keys, type Selection } from "./Keys";
import { Laid } from "./Laid";
import { Moving, Transforms, type Transform } from "./Moving";
import { Results } from "./Results";
import { SheetValues } from "./SheetValues";
import { Names } from "./Names";
import type { Edits } from "./Edits";
import type { History } from "./History";
import { Sliding } from "./Sliding";
import { Sheet, type Edited } from "./Sheet";
import type { Tab } from "./State";
import type { Store } from "./Store";
import { TOOLS, type Tool } from "./Tool";
import { Viewport } from "./Viewport";

/** The room left around a drawing moved out from under the results. */
const UNCOVERED = 40;

/** A part that cannot join the wire in hand, and the type of that wire. */
export interface Unjoined {
  readonly part: string;
  readonly wire: string;
}

/** How a wire in hand is let go. */
export interface Release {
  /** The part that cannot join it, with the title of the wire's type. */
  readonly unjoined?: Unjoined | undefined;
  /** Whether what takes its place is being dragged from the palette. */
  readonly dragging?: boolean;
  /** The drawing the pieces are left in, when it is not the one in view. */
  readonly drawing?: Design | undefined;
  /** The project of that drawing, when it goes out of view. */
  readonly title?: string | undefined;
  /** Whether it is left open, when that was judged already. */
  readonly open?: boolean;
  /** What is said of what let it go. */
  readonly said?: string | undefined;
}

/** Edits of the active tab. */
export class Editing {
  /** Whether the next size of the sheet fits the drawing. */
  private awaited = false;

  /** Where the state is. */
  private readonly store: Store;
  /** The edits still on their way. */
  private readonly edits: Edits;

  /** Edits of the state in `store`, after those of `edits` that are on their way. */
  public constructor(store: Store, edits: Edits) {
    this.store = store;
    this.edits = edits;
  }

  /**
   * A change that is not the wire's own. The converter offered for the drawing of before goes; a wire of which a piece
   * was taken or moved can no longer tell what is its own, and is let go.
   */
  public change(design: Design, keys?: readonly string[]): boolean {
    const before = this.store.sheet();
    if (!this.take(design, keys, false)) {
      return false;
    }
    const after = this.store.sheet();
    const { tool } = this.store.get();
    if (tool.kind === "wire" && tool.offer !== undefined && after?.design !== before?.design) {
      this.store.set({ tool: { ...tool, offer: undefined } });
    }
    const laid = Laid.inHand(tool);
    if (laid !== undefined && before !== undefined && after !== undefined && !laid.whole(after.design)) {
      this.release(this.emptied(), { open: laid.leftOpen(before, after) });
    }
    return true;
  }

  /**
   * A change that the wire in hand makes: what it adds is kept with it, and is one step to undo with what it added
   * before, unless something else was done between.
   */
  public lay(design: Design, keys?: readonly string[]): boolean {
    const tab = this.store.tab();
    const laid = Laid.inHand(this.store.get().tool);
    if (tab === undefined || laid === undefined || !this.take(design, keys, laid.continues(tab.history))) {
      return false;
    }
    const after = this.store.tab();
    if (after !== undefined && after.design !== tab.design) {
      // A step added to leaves the history as it was, and the record with it.
      this.record(laid.adding(tab, after));
    }
    return true;
  }

  /** Keeps `laid` with the wire or the tied part in hand, and drops the offer of a converter. */
  private record(laid: Laid): void {
    const { tool } = this.store.get();
    if (tool.kind === "wire") {
      this.store.set({ tool: { ...tool, laid, offer: undefined } });
    } else if (tool.kind === "place" && tool.tie !== undefined) {
      this.store.set({ tool: { ...tool, tie: { ...tool.tie, laid } } });
    }
  }

  /** What stays in hand when a wire or a tied part is let go by something done to the drawing. */
  private emptied(): Tool {
    const { tool } = this.store.get();
    if (tool.kind === "place") {
      return { ...tool, tie: undefined };
    }
    return tool.kind === "wire" && tool.once === true ? TOOLS.select : TOOLS.wire;
  }

  /**
   * The one way a wire in hand is let go: `next` takes its place. A part that cannot join it takes it back, when nothing
   * else was done since its first piece; else its pieces stay, which is said when they are left open. Without a wire in
   * hand, `next` is just taken.
   */
  public release(next: Tool, how: Release = {}): void {
    const laid = Laid.inHand(this.store.get().tool);
    let said = how.said;
    if (laid !== undefined && how.unjoined !== undefined) {
      said = this.refused(laid, how.unjoined);
    } else if (laid !== undefined && this.isLeftOpen(laid, how)) {
      said = [said, Laid.stays(how.title)].filter((each) => each !== undefined).join(" ");
    }
    const dragging = how.dragging ?? false;
    this.store.set({ tool: next, dragging, ...(said === undefined ? {} : { notice: said }) });
  }

  /** Lets the wire go for a part that cannot join it, and answers what is said of it. */
  private refused(laid: Laid, { part, wire }: Unjoined): string {
    const refusal = `${part} does not join ${Names.withArticle(wire)} wire`;
    if (this.takeBack(laid)) {
      return `${refusal}: the wire was taken back.`;
    }
    const sheet = this.store.sheet();
    if (sheet === undefined || !laid.any(sheet.design)) {
      return `${refusal}.`;
    }
    const open = laid.open(sheet) ? ", open at its end" : "";
    return `${refusal}: the wire stays in the drawing${open}.`;
  }

  /** Lets go of a wire in hand, if there is one, for something that is done without it. */
  public releaseWire(how: Release = {}): void {
    if (Laid.inHand(this.store.get().tool) !== undefined) {
      this.release(TOOLS.select, how);
    }
  }

  /** Whether the pieces stay open in the drawing that `how` speaks of, else in the one in view. */
  private isLeftOpen(laid: Laid, how: Release): boolean {
    const sheet = this.store.sheet();
    if (how.open !== undefined || sheet === undefined) {
      return how.open === true;
    }
    return laid.open(how.drawing === undefined ? sheet : new Sheet(how.drawing, sheet.catalog));
  }

  /**
   * Returns the drawing to what it was before the wire, when nothing else was done since; answers whether it did.
   * The settings of the runs are no part of the drawing, and stay.
   */
  private takeBack(laid: Laid): boolean {
    const tab = this.store.tab();
    const { catalog } = this.store.get();
    const origin = tab === undefined ? undefined : laid.restorable(tab.history);
    if (tab === undefined || catalog === undefined || origin === undefined) {
      return false;
    }
    const design = { ...origin.design, run: tab.design.run };
    const present = new Set(new Sheet(design, catalog).keys());
    const selection = new Set([...tab.selection].filter((key) => present.has(key)));
    this.store.update({ design, history: origin.history, selection });
    return true;
  }

  /**
   * Replaces the design, keeping the old one for undo, and selects `keys` when given; `sameStep` adds to the last step.
   * An edit that would join types that do not join is refused with the reason; answers whether it was taken.
   */
  private take(design: Design, keys: readonly string[] | undefined, sameStep: boolean): boolean {
    const tab = this.store.tab();
    if (tab === undefined || JSON.stringify(tab.design) === JSON.stringify(design)) {
      if (keys !== undefined) {
        this.select(keys);
      }
      return true;
    }
    const sheet = this.store.sheet();
    const refused = sheet === undefined ? undefined : Joining.refusal(sheet, new Sheet(design, sheet.catalog));
    this.store.set({ notice: refused });
    if (refused !== undefined) {
      return false;
    }
    const selection = keys === undefined ? tab.selection : new Set(keys);
    const history = sameStep ? tab.history : tab.history.changed(tab.design);
    this.store.update({ design, history, selection });
    return true;
  }

  /** Takes the result of an edit of the sheet, when there is one. */
  public apply(edited: Edited | undefined): void {
    if (edited !== undefined) {
      this.change(edited.design, edited.keys);
    }
  }

  /** Selects `keys`. */
  public select(keys: Iterable<string>): void {
    this.store.update({ selection: new Set(keys) });
    this.store.set({ naming: undefined });
  }

  /** Selects everything. */
  public selectAll(): void {
    this.select(this.store.sheet()?.keys() ?? []);
  }

  /** Back one change. */
  public undo(): void {
    this.step((tab) => tab.history.undo(tab.design));
  }

  /** Forward one change. */
  public redo(): void {
    this.step((tab) => tab.history.redo(tab.design));
  }

  /**
   * Takes a step of the history. What was typed before it and is still being read lands first, so that the step is
   * over it; what a table holds unread was meant for the drawing of before, and goes.
   */
  private step(taken: (tab: Tab) => ReturnType<History["undo"]>): void {
    const tab = this.store.tab();
    if (tab === undefined) {
      return;
    }
    if (this.edits.busy) {
      void this.edits.done().then(() => {
        if (this.store.get().active === tab.directory) {
          this.step(taken);
        }
      });
      return;
    }
    this.store.update({ held: {} });
    this.restore(taken(tab));
    this.dropRoute();
  }

  /** A wire half drawn is let go, so that what follows is a step of its own. */
  private dropRoute(): void {
    const { tool } = this.store.get();
    if (Laid.inHand(tool) !== undefined) {
      this.release(tool.kind === "place" ? { ...tool, tie: undefined } : TOOLS.wire);
    }
  }

  /** Takes a step of the history, keeping selected what is still there and the settings of the runs. */
  private restore(step: ReturnType<History["undo"]>): void {
    const { catalog } = this.store.get();
    const tab = this.store.tab();
    if (step === undefined || tab === undefined || catalog === undefined) {
      return;
    }
    const present = new Set(new Sheet(step.design, catalog).keys());
    const selection = new Set([...tab.selection].filter((key) => present.has(key)));
    // The settings of a run are no part of the drawing: undo leaves them.
    this.store.update({ history: step.history, design: { ...step.design, run: tab.design.run }, selection });
  }

  /** Removes what is selected. */
  public remove(): void {
    const sheet = this.store.sheet();
    const selection = this.store.tab()?.selection;
    if (sheet !== undefined && selection !== undefined && selection.size > 0) {
      this.change(sheet.removed(selection), []);
    }
  }

  /** Moves the selection by a change of place; says so when the wires cannot follow. */
  public transform(make: (sheet: Sheet, selection: Selection) => Transform): void {
    const sheet = this.store.sheet();
    const selection = this.store.tab()?.selection;
    if (sheet !== undefined && selection !== undefined && selection.size > 0) {
      this.follow(new Moving(sheet, selection, make(sheet, selection)).apply());
    }
  }

  /** Takes a move when it kept the nets, else says why nothing moved. */
  private follow(edited: Edited | undefined): void {
    if (edited === undefined) {
      this.store.set({ notice: "Not there: it would join or part nets." });
    } else {
      this.apply(edited);
    }
  }

  /** Moves the selection by `by`. */
  public shift(by: Point): void {
    this.transform(() => Transforms.shift(by));
  }

  /** Slides a piece of wire sideways. */
  public slide(wire: Segment, by: Point): void {
    const sheet = this.store.sheet();
    if (sheet !== undefined) {
      this.follow(new Sliding(sheet, wire, by).apply());
    }
  }

  /** A quarter turn clockwise: of the part in hand, else of the selection. */
  public rotate(): void {
    this.orient(
      (of) => ({ turn: (of.turn + 1) % 4, mirror: of.mirror }),
      (pivot) => Transforms.turn(pivot, 1),
    );
  }

  /** A quarter turn anticlockwise. */
  public rotateBack(): void {
    this.orient(
      (of) => ({ turn: (of.turn + 3) % 4, mirror: of.mirror }),
      (pivot) => Transforms.turn(pivot, 3),
    );
  }

  /** Flips left to right: the part in hand, else the selection. */
  public flipAcross(): void {
    this.orient(
      (of) => ({ turn: (4 - of.turn) % 4, mirror: !of.mirror }),
      (pivot) => Transforms.flipAcross(pivot),
    );
  }

  /** Flips top to bottom: the part in hand, else the selection. */
  public flipDown(): void {
    this.orient(
      (of) => ({ turn: (6 - of.turn) % 4, mirror: !of.mirror }),
      (pivot) => Transforms.flipDown(pivot),
    );
  }

  /** Changes how the part in hand lies, else moves the selection about its middle. */
  private orient(held: (of: Orientation) => Orientation, chosen: (pivot: Point) => Transform): void {
    const { tool } = this.store.get();
    if (tool.kind === "place") {
      const tie = tool.tie === undefined ? undefined : { ...tool.tie, turned: true };
      this.store.set({ tool: { ...tool, ...held(tool), tie } });
      return;
    }
    this.transform((sheet, selection) => chosen(Transforms.pivot(sheet, selection)));
  }

  /** Takes a copy of the selection in hand, leaving the clipboard as it is. */
  public duplicate(): void {
    const sheet = this.store.sheet();
    const selection = this.store.tab()?.selection;
    if (sheet === undefined || selection === undefined || this.store.get().tool.kind !== "select") {
      return;
    }
    const fragment = Fragment.copy(sheet, selection);
    if (fragment !== undefined) {
      this.store.set({ tool: { kind: "paste", fragment }, gesture: undefined });
    }
  }

  /** Drops the part in hand, else removes the selection. */
  public discard(): void {
    if (this.store.get().tool.kind === "select") {
      this.remove();
    } else {
      this.release(TOOLS.select);
    }
  }

  /** Keeps a copy of the selection. */
  public copy(): void {
    const sheet = this.store.sheet();
    const selection = this.store.tab()?.selection;
    if (sheet === undefined || selection === undefined) {
      return;
    }
    const clipboard = Fragment.copy(sheet, selection);
    if (clipboard !== undefined) {
      this.store.set({ clipboard });
    }
  }

  /** Copies and removes. */
  public cut(): void {
    this.copy();
    this.remove();
  }

  /** Takes the copy in hand, to be laid with a click. */
  public paste(): void {
    const { clipboard } = this.store.get();
    if (clipboard !== undefined) {
      this.release({ kind: "paste", fragment: clipboard });
      this.store.set({ gesture: undefined });
    }
  }

  /** Lays the fragment in hand at `at`. */
  public drop(fragment: Fragment, at: Point): void {
    const sheet = this.store.sheet();
    if (sheet !== undefined) {
      this.apply(fragment.paste(sheet, at));
      this.store.set({ tool: TOOLS.select });
    }
  }

  /** Has the drawing in view fitted again when the size of the sheet is next told. */
  public fitWhenSized(): void {
    this.awaited = true;
  }

  /** Takes the size of the sheet's area, in pixels. */
  public sized(width: number, height: number): void {
    this.store.set({ area: [width, height] });
    if (this.awaited && width > 0 && height > 0 && this.store.sheet() !== undefined) {
      this.awaited = false;
      this.fit();
    }
  }

  /** Shows the whole drawing, with the values written around it. */
  public fit(): void {
    const sheet = this.store.sheet();
    const drawn = sheet?.bounds();
    const { area, values } = this.store.get();
    const [width, height] = area;
    const operating = Results.operatingOf(this.store.tab()?.results);
    const box = sheet && drawn && SheetValues.around(drawn, SheetValues.of(sheet, operating, values));
    const viewport = box === undefined ? new Viewport() : Viewport.fit(box, width, height);
    this.store.update({ viewport });
  }

  /**
   * Moves the drawing up when a sheet made `height` pixels high would hide its lower part, never so far as to hide its
   * top.
   */
  public uncover(height: number): void {
    const tab = this.store.tab();
    const box = this.store.sheet()?.bounds();
    if (tab === undefined || box === undefined) {
      return;
    }
    const hidden = tab.viewport.screen([box[0], box[3]])[1] + UNCOVERED - height;
    const room = tab.viewport.screen([box[0], box[1]])[1] - UNCOVERED;
    const up = Math.min(hidden, room);
    if (up > 0) {
      this.store.update({ viewport: tab.viewport.panned([0, -up]) });
    }
  }

  /** Selects the element a fault or a list names: a component, probe or label. */
  public reveal(name: string): void {
    const design = this.store.tab()?.design;
    const component = design?.components.find((candidate) => candidate.name === name);
    const probe = design?.probes.find((candidate) => candidate.name === name);
    const label = design?.labels.find((candidate) => candidate.name === name);
    if (component !== undefined) {
      this.select([Keys.component(component)]);
    } else if (probe !== undefined) {
      this.select([Keys.probe(probe)]);
    } else if (label !== undefined) {
      this.select([Keys.label(label)]);
    }
  }

  /** Selects the parts called `names` and brings them to the middle of the view; other names are revealed alone. */
  public show(names: readonly string[]): void {
    const tab = this.store.tab();
    const sheet = this.store.sheet();
    const found = tab?.design.components.filter((component) => names.includes(component.name)) ?? [];
    const box =
      sheet === undefined ? undefined : Geometry.union(found.map((component) => sheet.catalog.bounds(component)));
    const [first] = names;
    if (tab === undefined || box === undefined) {
      if (first !== undefined) {
        this.reveal(first);
      }
      return;
    }
    this.select(found.map((component) => Keys.component(component)));
    const [width, height] = this.store.get().area;
    const middle = tab.viewport.screen([(box[0] + box[2]) / 2, (box[1] + box[3]) / 2]);
    this.store.update({ viewport: tab.viewport.panned([width / 2 - middle[0], height / 2 - middle[1]]) });
  }

  /** Renames or changes a field through an edit of the sheet; answers why it was refused, when it was. */
  public fields(edit: (sheet: Sheet) => Naming | undefined): string | undefined {
    const sheet = this.store.sheet();
    const edited = sheet === undefined ? undefined : edit(sheet);
    if (edited !== undefined && "fault" in edited) {
      return edited.fault;
    }
    this.apply(edited);
    return undefined;
  }

  /** Reads a current probe as the voltage there, or the other way round. */
  public remeasure(probe: Probe): void {
    const sheet = this.store.sheet();
    if (sheet === undefined) {
      return;
    }
    const at = sheet.probeAt(probe);
    const refused = probe.measures === "voltage" && at !== undefined ? sheet.noCurrent(at) : undefined;
    if (refused === undefined) {
      this.apply(Fields.remeasured(sheet, probe));
    } else {
      this.store.set({ notice: refused });
    }
  }

  /** Places the part a fault offers, wired to the terminal it names. */
  public accept(offer: Offer): void {
    const sheet = this.store.sheet();
    if (sheet === undefined) {
      return;
    }
    const edited = Offering.placed(sheet, offer);
    if (edited === undefined) {
      const title = sheet.catalog.part(offer.part)?.title ?? offer.part;
      this.store.set({ notice: `There is no room beside \`${offer.terminal}\`: place ${title} by hand.` });
    } else {
      this.apply(edited);
    }
  }

  /** Changes a component of the sheet. */
  public component(name: string, make: (sheet: Sheet, design: Design) => Design): void {
    const sheet = this.store.sheet();
    if (sheet?.design.components.some((component) => component.name === name) === true) {
      this.change(make(sheet, sheet.design));
    }
  }

  /** Sets one param of a component, of its waveform when `waveform` is set. */
  public param(name: string, param: string, value: string, waveform: boolean): void {
    this.component(name, (_, design) => {
      const component = design.components.find((candidate) => candidate.name === name);
      if (component === undefined) {
        return design;
      }
      if (waveform && component.waveform !== undefined) {
        const params = Fields.withParam(component.waveform.params, param, value);
        return Fields.replaced(design, { ...component, waveform: { ...component.waveform, params } });
      }
      return Fields.replaced(design, { ...component, params: Fields.withParam(component.params, param, value) });
    });
  }
}
