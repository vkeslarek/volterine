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

  /** The keys of the editor; `save` writes the project and `run` opens the run dialog. */
  public constructor(store: Store, editing: Editing, pointing: Pointing, save: () => void, run: () => void) {
    this.store = store;
    this.actions = new Map<string, () => void>([
      [
        "r",
        () => {
          editing.rotate();
        },
      ],
      [
        "shift+r",
        () => {
          editing.rotateBack();
        },
      ],
      [
        "x",
        () => {
          editing.flipDown();
        },
      ],
      [
        "y",
        () => {
          editing.flipAcross();
        },
      ],
      [
        "m",
        () => {
          editing.flipAcross();
        },
      ],
      [
        "control+d",
        () => {
          editing.duplicate();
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
      ["f5", run],
    ]);
  }

  /** Carries out a stroke; answers whether the editor took it. */
  public press(stroke: Stroke): boolean {
    const shifted = stroke.shift && (stroke.control || stroke.key.toLowerCase() === "r");
    const modifiers = `${stroke.control ? "control+" : ""}${shifted ? "shift+" : ""}`;
    const name = `${modifiers}${stroke.key.toLowerCase()}`;
    const action = this.actions.get(name);
    if (this.store.get().dialog.kind === "none") {
      action?.();
      return action !== undefined;
    }
    if (name === "escape") {
      this.store.set({ dialog: { kind: "none" } });
    }
    // The browser's own reload and save must not take these from under a dialog.
    return name === "f5" || name === "control+s";
  }

  /** Changes which leg of a route comes first. */
  private swap(): void {
    const { tool } = this.store.get();
    if (tool.kind === "wire") {
      this.store.set({ tool: { ...tool, swapped: !tool.swapped } });
    }
  }
}
