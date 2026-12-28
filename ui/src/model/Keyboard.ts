/** The keys of the editor. */

import type { Editing } from "./Editing";
import type { PlotHover } from "./PlotHover";
import type { Pointing } from "./Pointing";
import type { Results } from "./Results";
import type { Store } from "./Store";
import { TOOLS } from "./Tool";

/** A key press. */
export interface Stroke {
  readonly key: string;
  readonly control: boolean;
  readonly shift: boolean;
}

/** What the keys reach besides the drawing. */
export interface Commands {
  readonly save: () => void;
  readonly run: () => void;
  /** Runs again with the last settings, without the dialog. */
  readonly runAgain: () => void;
  readonly results: Results;
  readonly plot: PlotHover;
}

/** The keys over the sheet. */
export class Keyboard {
  /** Where the state is. */
  private readonly store: Store;
  /** What the keys reach. */
  private readonly commands: Commands;
  /** Actions by stroke, written `control+shift+key`. */
  private readonly actions: ReadonlyMap<string, () => void>;

  /** The keys of the editor. */
  public constructor(store: Store, editing: Editing, pointing: Pointing, commands: Commands) {
    const { save, run, runAgain, results } = commands;
    this.store = store;
    this.commands = commands;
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
          const { full } = store.get().results;
          if (full && store.tab()?.selection.size === 0 && store.get().tool.kind === "select") {
            results.area({ full: false });
          } else {
            pointing.cancel();
          }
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
      ["control+enter", runAgain],
      [
        "f4",
        () => {
          results.toggleFull();
        },
      ],
      [
        "shift+f4",
        () => {
          results.toggleOpen();
        },
      ],
      ["f5", run],
    ]);
  }

  /** Carries out a stroke; answers whether the editor took it. */
  public press(stroke: Stroke): boolean {
    const shifted = stroke.shift && (stroke.control || ["r", "f4"].includes(stroke.key.toLowerCase()));
    const modifiers = `${stroke.control ? "control+" : ""}${shifted ? "shift+" : ""}`;
    const name = `${modifiers}${stroke.key.toLowerCase()}`;
    const action = this.actions.get(name);
    if (this.store.get().dialog.kind === "none") {
      if (this.commands.plot.press(name)) {
        return true;
      }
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
