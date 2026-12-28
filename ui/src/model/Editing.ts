/** The edits of the drawing in view, each one a step of its history. */

import { Fragment } from "./Clipboard";
import type { Design } from "./Design";
import { Fields } from "./Fields";
import type { Point } from "./Geometry";
import { Keys, type Selection } from "./Keys";
import { Moving, Transforms, type Transform } from "./Moving";
import type { History } from "./History";
import { Sheet, type Edited } from "./Sheet";
import type { Store } from "./Store";
import { TOOLS } from "./Tool";
import { Viewport } from "./Viewport";

/** Edits of the active tab. */
export class Editing {
  /** Where the state is. */
  private readonly store: Store;

  /** Edits of the state in `store`. */
  public constructor(store: Store) {
    this.store = store;
  }

  /** Replaces the design, keeping the old one for undo, and selects `keys` when given. */
  public change(design: Design, keys?: readonly string[]): void {
    const tab = this.store.tab();
    if (tab === undefined || JSON.stringify(tab.design) === JSON.stringify(design)) {
      if (keys !== undefined) {
        this.select(keys);
      }
      return;
    }
    const selection = keys === undefined ? tab.selection : new Set(keys);
    this.store.update({ design, history: tab.history.changed(tab.design), selection });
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
  }

  /** Selects everything. */
  public selectAll(): void {
    this.select(this.store.sheet()?.keys() ?? []);
  }

  /** Back one change. */
  public undo(): void {
    const tab = this.store.tab();
    this.restore(tab?.history.undo(tab.design));
  }

  /** Forward one change. */
  public redo(): void {
    const tab = this.store.tab();
    this.restore(tab?.history.redo(tab.design));
  }

  /** Takes a step of the history, keeping selected what is still there. */
  private restore(step: ReturnType<History["undo"]>): void {
    const { catalog } = this.store.get();
    const tab = this.store.tab();
    if (step === undefined || tab === undefined || catalog === undefined) {
      return;
    }
    const present = new Set(new Sheet(step.design, catalog).keys());
    const selection = new Set([...tab.selection].filter((key) => present.has(key)));
    this.store.update({ ...step, selection });
  }

  /** Removes what is selected. */
  public remove(): void {
    const sheet = this.store.sheet();
    const selection = this.store.tab()?.selection;
    if (sheet !== undefined && selection !== undefined && selection.size > 0) {
      this.change(sheet.removed(selection), []);
    }
  }

  /** Moves the selection by a change of place. */
  public transform(make: (sheet: Sheet, selection: Selection) => Transform): void {
    const sheet = this.store.sheet();
    const selection = this.store.tab()?.selection;
    if (sheet !== undefined && selection !== undefined && selection.size > 0) {
      this.apply(new Moving(sheet, selection, make(sheet, selection)).apply());
    }
  }

  /** Moves the selection by `by`. */
  public shift(by: Point): void {
    this.transform(() => Transforms.shift(by));
  }

  /** A quarter turn clockwise: of the part in hand, else of the selection. */
  public rotate(): void {
    const { tool } = this.store.get();
    if (tool.kind === "place") {
      this.store.set({ tool: { ...tool, turn: (tool.turn + 1) % 4 } });
      return;
    }
    this.transform((sheet, selection) => Transforms.turn(Transforms.pivot(sheet, selection)));
  }

  /** Mirrors left to right: the part in hand, else the selection. */
  public mirror(): void {
    const { tool } = this.store.get();
    if (tool.kind === "place") {
      this.store.set({ tool: { ...tool, turn: (4 - tool.turn) % 4, mirror: !tool.mirror } });
      return;
    }
    this.transform((sheet, selection) => Transforms.mirror(Transforms.pivot(sheet, selection)));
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

  /** Renames or changes a field through an edit of the sheet. */
  public fields(edit: (sheet: Sheet) => Edited | undefined): void {
    const sheet = this.store.sheet();
    if (sheet !== undefined) {
      this.apply(edit(sheet));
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
