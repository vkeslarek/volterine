/** The entries of the menu of the right button and of the quick bar: what can be done to what is in hand or selected. */

import type { Point } from "./Geometry";
import { Keys } from "./Keys";
import { Results } from "./Results";
import { States, type State } from "./State";
import type { Studio } from "./Studio";

/** The pixels of the menu: its width, the height of a line, of a rule and of the frame; the theme draws it to these. */
const MENU = { width: 244, line: 28, rule: 9, padding: 10 } as const;

/** One action on what is held or selected. */
export interface Action {
  readonly id: "turnBack" | "turn" | "flipAcross" | "flipDown" | "duplicate" | "remove";
  readonly label: string;
  /** The key that does the same. */
  readonly key: string;
  readonly enabled: boolean;
  readonly act: () => void;
}

/** One entry of the menu. */
export interface MenuEntry {
  readonly label: string;
  readonly key: string;
  readonly act: () => void;
  /** Whether a rule parts it from the entry above. */
  readonly ruled?: boolean;
}

/** Building the menu and the bar. */
export class Menu {
  /** The actions of the quick bar, always the same and in the same order; those with nothing to act on are off. */
  public static actions(studio: Studio, state: State): Action[] {
    const { editing } = studio;
    const selection = States.active(state)?.selection ?? new Set<string>();
    const movable = [...selection].some((key) => Keys.wireOf(key) === undefined);
    const placing = state.tool.kind === "place";
    const turns = placing || (state.tool.kind === "select" && movable);
    const duplicates = state.tool.kind === "select" && movable;
    const removes = placing || (state.tool.kind === "select" && selection.size > 0);
    const action = (id: Action["id"], label: string, key: string, enabled: boolean, act: () => void): Action => ({
      id,
      label,
      key,
      enabled,
      act,
    });
    return [
      action("turnBack", "Turn left", "Shift+R", turns, () => {
        editing.rotateBack();
      }),
      action("turn", "Turn right", "R", turns, () => {
        editing.rotate();
      }),
      action("flipAcross", "Flip left to right", "Y", turns, () => {
        editing.flipAcross();
      }),
      action("flipDown", "Flip top to bottom", "X", turns, () => {
        editing.flipDown();
      }),
      action("duplicate", "Duplicate", "Ctrl+D", duplicates, () => {
        editing.duplicate();
      }),
      action("remove", placing ? "Drop the part in hand" : "Delete", placing ? "Esc" : "Del", removes, () => {
        editing.discard();
      }),
    ];
  }

  /** Where the menu opens: at the press, moved left or up as far as it must to stay inside the sheet. */
  public static place(press: Point, area: Point, entries: readonly MenuEntry[]): Point {
    const rules = entries.filter((entry) => entry.ruled === true).length;
    const [width, height] = [MENU.width, entries.length * MENU.line + rules * MENU.rule + MENU.padding];
    return [Math.max(0, Math.min(press[0], area[0] - width)), Math.max(0, Math.min(press[1], area[1] - height))];
  }

  /** The entries of the menu for the state the studio is in. */
  public static entries(studio: Studio, state: State): MenuEntry[] {
    const selection = States.active(state)?.selection ?? new Set<string>();
    if (state.tool.kind === "select" && selection.size === 0) {
      return Menu.ofSheet(studio, state);
    }
    const actions = Menu.actions(studio, state).filter((action) => action.enabled);
    if (state.tool.kind !== "select") {
      const stop: MenuEntry = {
        label: "Stop placing",
        key: "Esc",
        act: () => {
          studio.pointing.cancel();
        },
      };
      return [...actions.filter((action) => action.id !== "remove"), stop];
    }
    const copy: MenuEntry = {
      label: "Copy",
      key: "Ctrl+C",
      act: () => {
        studio.editing.copy();
      },
    };
    const plot: MenuEntry = {
      label: "Plot",
      key: "Ctrl+click",
      act: () => {
        studio.results.plotSelected();
      },
    };
    // What copies it, what turns it, and what takes it away, a rule between.
    const taking = actions.filter((action) => action.id === "duplicate");
    const turning = actions.filter((action) => action.id !== "duplicate" && action.id !== "remove");
    const removing = actions.filter((action) => action.id === "remove");
    const kept = taking.length === 0 ? [] : [copy, ...taking];
    const first = Results.plottable(state) === undefined ? [] : [plot];
    return Menu.ruled([first, kept, turning, removing]);
  }

  /** The entries of `groups` in turn, each group after the first that has any under a rule. */
  private static ruled(groups: readonly (readonly MenuEntry[])[]): MenuEntry[] {
    return groups
      .filter((group) => group.length > 0)
      .flatMap((group, at) => group.map((entry, place) => ({ ...entry, ruled: at > 0 && place === 0 })));
  }

  /** The entries over the empty sheet. */
  private static ofSheet(studio: Studio, state: State): MenuEntry[] {
    const { editing } = studio;
    const paste: MenuEntry = {
      label: "Paste",
      key: "Ctrl+V",
      act: () => {
        editing.paste();
      },
    };
    const fit: MenuEntry = {
      label: "Show the whole drawing",
      key: "F",
      act: () => {
        editing.fit();
      },
    };
    return state.clipboard === undefined ? [fit] : [paste, fit];
  }
}
