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
import { Moving, Transforms, type Transform } from "./Moving";
import type { History } from "./History";
import { Sliding } from "./Sliding";
import { Sheet, type Edited } from "./Sheet";
import type { Store } from "./Store";
import { TOOLS } from "./Tool";
import { Viewport } from "./Viewport";

/** The room left around a drawing moved out from under the results. */
const UNCOVERED = 40;

/** Edits of the active tab. */
export class Editing {
  /** Where the state is. */
  private readonly store: Store;

  /** Edits of the state in `store`. */
  public constructor(store: Store) {
    this.store = store;
  }

  /**
   * Replaces the design, keeping the old one for undo, and selects `keys` when given; `sameStep` adds to the last step.
   * An edit that would join types that do not join is refused with the reason; answers whether it was taken.
   */
  public change(design: Design, keys?: readonly string[], sameStep = false): boolean {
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
    this.settle();
    return true;
  }

  /**
   * A wire in hand after a change of the drawing: the converter offered for the drawing of before goes, and what comes
   * next is a step of its own.
   */
  private settle(): void {
    const { tool } = this.store.get();
    if (tool.kind === "wire" && (tool.offer !== undefined || tool.laid === true)) {
      this.store.set({ tool: { ...tool, offer: undefined, laid: false } });
    }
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
    this.dropRoute();
    const tab = this.store.tab();
    this.restore(tab?.history.undo(tab.design));
  }

  /** Forward one change. */
  public redo(): void {
    this.dropRoute();
    const tab = this.store.tab();
    this.restore(tab?.history.redo(tab.design));
  }

  /** A wire half drawn is dropped, so that what follows is a step of its own. */
  private dropRoute(): void {
    const { tool } = this.store.get();
    if (tool.kind === "wire" && tool.from !== undefined) {
      this.store.set({ tool: TOOLS.wire });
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
    const { tool } = this.store.get();
    if (tool.kind === "select") {
      this.remove();
    } else {
      this.store.set({ tool: TOOLS.select, dragging: false });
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
      this.store.set({ tool: { kind: "paste", fragment: clipboard }, gesture: undefined });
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

  /** Shows the whole drawing. */
  public fit(): void {
    const box = this.store.sheet()?.bounds();
    const [width, height] = this.store.get().area;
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
