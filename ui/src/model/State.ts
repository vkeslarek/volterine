/** Everything the window shows. Each change makes a new state. */

import type { Issue, JobStatus, Net } from "./Answers";
import type { Catalog } from "./Catalog";
import type { Fragment } from "./Clipboard";
import type { Design } from "./Design";
import type { Point } from "./Geometry";
import type { Gesture } from "./Gesture";
import { History } from "./History";
import type { Selection } from "./Keys";
import { TOOLS, type Tool } from "./Tool";
import { Viewport } from "./Viewport";

/** One open project. */
export interface Tab {
  readonly directory: string;
  readonly design: Design;
  readonly saved: Design;
  readonly history: History;
  readonly selection: Selection;
  readonly viewport: Viewport;
  readonly issues: readonly Issue[];
  readonly nets: readonly Net[];
}

/** The dialog that is open. */
export type Dialog =
  | { readonly kind: "none" }
  | { readonly kind: "new" }
  | { readonly kind: "open" }
  | { readonly kind: "run" }
  | { readonly kind: "close"; readonly directory: string };

/** The run of one project. */
export interface Run {
  readonly directory: string;
  readonly job: number | undefined;
  readonly status: JobStatus | undefined;
}

/** The colours asked for. */
export const THEMES = ["system", "light", "dark"] as const;

/** One choice of colours. */
export type Theme = (typeof THEMES)[number];

/** The whole state. */
export interface State {
  readonly catalog: Catalog | undefined;
  readonly tabs: readonly Tab[];
  readonly active: string;
  readonly tool: Tool;
  /** Whether the part in hand is being dragged from the palette. */
  readonly dragging: boolean;
  /** The grid point under the pointer while it is over the sheet. */
  readonly pointer: Point | undefined;
  /** Whether the pointer is within reach of a terminal or a wire end. */
  readonly onConnector: boolean;
  readonly gesture: Gesture | undefined;
  /** Where the menu of the right button is open, in pixels of the sheet. */
  readonly menu: Point | undefined;
  readonly clipboard: Fragment | undefined;
  readonly dialog: Dialog;
  readonly run: Run | undefined;
  readonly advice: readonly string[];
  readonly theme: Theme;
  /** The label just laid, whose name field takes the keys. */
  readonly naming: string | undefined;
  /** An error to show. */
  readonly notice: string | undefined;
  /** Pixels of the sheet's area. */
  readonly area: Point;
}

/** Making and reading states. */
export class States {
  /** The state at start. */
  public static initial(theme: Theme): State {
    return {
      catalog: undefined,
      tabs: [],
      active: "",
      tool: TOOLS.select,
      dragging: false,
      pointer: undefined,
      onConnector: false,
      gesture: undefined,
      menu: undefined,
      clipboard: undefined,
      dialog: { kind: "none" },
      run: undefined,
      advice: [],
      theme,
      notice: undefined,
      naming: undefined,
      area: [900, 600],
    };
  }

  /** A tab of a project just opened. */
  public static tab(directory: string, design: Design, viewport = new Viewport()): Tab {
    return {
      directory,
      design,
      saved: design,
      history: History.empty(),
      selection: new Set(),
      viewport,
      issues: [],
      nets: [],
    };
  }

  /** The tab in view. */
  public static active(state: State): Tab | undefined {
    return state.tabs.find((tab) => tab.directory === state.active);
  }

  /** Whether a tab has changes that are not on disk. */
  public static dirty(tab: Tab): boolean {
    return tab.design !== tab.saved && JSON.stringify(tab.design) !== JSON.stringify(tab.saved);
  }

  /** The name of a project: its folder's. */
  public static title(directory: string): string {
    return directory.split(/[/\\]/).filter(Boolean).at(-1) ?? directory;
  }
}
