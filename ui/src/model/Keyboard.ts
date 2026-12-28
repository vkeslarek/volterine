/** The keys of the editor. */

import type { Editing } from "./Editing";
import type { Pointing } from "./Pointing";
import type { Store } from "./Store";
import { TOOLS } from "./Tool";

/** A key press. */
export interface Stroke {
  readonly key: string;
  readonly control: boolean;
  readonly shift: boolean;
}

/** The keys over the sheet. */
export class Keyboard {
  /** Where the state is. */
  private readonly store: Store;
  /** Actions by stroke, written `control+shift+key`. */
  private readonly actions: ReadonlyMap<string, () => void>;

  /** The keys of the editor; `save` writes the project. */
  public constructor(store: Store, editing: Editing, pointing: Pointing, save: () => void) {
    this.store = store;
    this.actions = new Map<string, () => void>([
      [
        "r",
        () => {
          editing.rotate();
        },
      ],
      [
        "m",
        () => {
          editing.mirror();
        },
      ],
      [
        "f",
        () => {
          editing.fit();
        },
      ],
      [
        "delete",
        () => {
          editing.remove();
        },
      ],
      [
        "backspace",
        () => {
          editing.remove();
        },
      ],
      [
        "escape",
        () => {
          pointing.cancel();
        },
      ],
      [
        " ",
        () => {
          this.swap();
        },
      ],
      [
        "w",
        () => {
          store.set({ tool: TOOLS.wire });
        },
      ],
      [
        "g",
        () => {
          store.set({ tool: TOOLS.ground });
        },
      ],
      [
        "l",
        () => {
          store.set({ tool: TOOLS.label });
        },
      ],
      [
        "p",
        () => {
          store.set({ tool: TOOLS.probe });
        },
      ],
      [
        "control+a",
        () => {
          editing.selectAll();
        },
      ],
      [
        "control+c",
        () => {
          editing.copy();
        },
      ],
      [
        "control+x",
        () => {
          editing.cut();
        },
      ],
      [
        "control+v",
        () => {
          editing.paste();
        },
      ],
      [
        "control+z",
        () => {
          editing.undo();
        },
      ],
      [
        "control+shift+z",
        () => {
          editing.redo();
        },
      ],
      [
        "control+y",
        () => {
          editing.redo();
        },
      ],
      ["control+s", save],
    ]);
  }

  /** Carries out a stroke; answers whether the editor took it. */
  public press(stroke: Stroke): boolean {
    const modifiers = `${stroke.control ? "control+" : ""}${stroke.shift && stroke.control ? "shift+" : ""}`;
    const action = this.actions.get(`${modifiers}${stroke.key.toLowerCase()}`);
    const blocked = this.store.get().dialog.kind !== "none";
    if (action === undefined || blocked) {
      return false;
    }
    action();
    return true;
  }

  /** Changes which leg of a route comes first. */
  private swap(): void {
    const { tool } = this.store.get();
    if (tool.kind === "wire") {
      this.store.set({ tool: { ...tool, swapped: !tool.swapped } });
    }
  }
}
