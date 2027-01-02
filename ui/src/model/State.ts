/** Everything the window shows. Each change makes a new state. */

import type { FastDetail } from "./Fast";
import type { Recovered } from "./Answers";
import { SHEET_LAYERED } from "./SheetLayer";
import type { PlotTool } from "./PlotTool";
import { Board, type BoardState } from "./Board";
import type { Held, Told } from "./TableEntry";
import type { Issue, JobStatus } from "./Answers";
import type { Catalog } from "./Catalog";
import type { Fragment } from "./Clipboard";
import type { Screen } from "./Scope";
import type { AnalysisForm, Stimulus, LargestStep } from "./Forms";
import type { Design } from "./Design";
import type { Point } from "./Geometry";
import type { Gesture } from "./Gesture";
import { History } from "./History";
import type { OperatingData, ResultAnalysis, ResultSummary } from "./ResultAnswers";
import type { Selection } from "./Keys";
import type { ValuesShown } from "./SheetValues";
import { Shelves, type Shelf } from "./Shelf";
import { TOOLS, type Tool } from "./Tool";
import { Viewport } from "./Viewport";

/** The faults of a failed run, with the drawing they speak of. */
export interface Found {
  readonly design: Design;
  readonly issues: readonly Issue[];
}

/** What a project's results area holds: the results, the one in view and the board of plots. */
export interface ResultsView {
  readonly list: readonly ResultSummary[];
  readonly shown: ResultAnalysis | undefined;
  /** The live run, which is none of the results; and whether the area shows its scope, held on a stretch or not. */
  readonly live: ResultSummary | undefined;
  readonly instrument: boolean;
  readonly held: Screen | undefined;
  /** The plots of the project, of every analysis. */
  readonly board: BoardState;
  /** The tool held over the plots of each result. */
  readonly tools: Partial<Record<ResultAnalysis, PlotTool>>;
  /** The parts of the operating point, of the run they were read from. */
  readonly operating: OperatingData | undefined;
  /** What is said of the results closed last, while the closing can be taken back. */
  readonly closed?: string | undefined;
  /** The result that a run asked for would have made again, so that none was made. */
  readonly same?: string | undefined;
}

/** The results area of the window. */
export interface Area {
  readonly open: boolean;
  /** Whether it has the whole window. */
  readonly full: boolean;
  /** Its height in pixels when it is under the sheet. */
  readonly height: number;
}

/** One open project. */
export interface Tab {
  readonly directory: string;
  readonly design: Design;
  readonly saved: Design;
  readonly history: History;
  readonly selection: Selection;
  readonly viewport: Viewport;
  readonly issues: readonly Issue[];
  /** What stood in the way of the last save: it stays until a later save answers, whatever is edited. */
  readonly inTheWay: readonly Issue[];
  /** What was typed, pasted or chosen for a table and is not taken, by the table and the cell it was meant for. */
  readonly held: Readonly<Record<string, Held>>;
  /** How the last paste into each table was read, which holds while the table is as it left it. */
  readonly told: Readonly<Record<string, Told>>;
  /** Whether a run or a check was asked for since it was opened. */
  readonly judged: boolean;
  /** What the last run that failed named, on the drawing as it ran. */
  readonly found: Found | undefined;
  readonly results: ResultsView;
  /** A drawing kept before the program ended, offered once. */
  readonly recovery: Recovered | undefined;
}

/** The dialog that is open. */
export type Dialog =
  | { readonly kind: "none" }
  | { readonly kind: "new" }
  | { readonly kind: "open" }
  /** The setup of a run; opened on the field at `fault` when a run could not start for it. */
  | { readonly kind: "run"; readonly fault?: Issue | undefined }
  | { readonly kind: "settings" }
  | { readonly kind: "about" }
  | { readonly kind: "close"; readonly directory: string }
  | { readonly kind: "replace-board"; readonly directory: string };

/** The run of one project. */
export interface Run {
  readonly directory: string;
  /** Whether it only checks. */
  readonly checking: boolean;
  /** The analysis a run does. */
  readonly analysis: ResultAnalysis | undefined;
  readonly job: number | undefined;
  readonly status: JobStatus | undefined;
  /** The first share it told and when, from which what is left is worked out. */
  readonly since?: { readonly elapsed: number; readonly share: number } | undefined;
  /** The pace asked of a transient, in simulated seconds a second; none goes as fast as it can. */
  readonly pace?: number | undefined;
  /** Whether it is a transient that goes until it is stopped. */
  readonly live?: boolean;
  /** The analyses asked for with a cancelled one and not run. */
  readonly left?: readonly ResultAnalysis[];
}

/** The colours asked for. */
export const THEMES = ["system", "light", "dark"] as const;

/** The compiler that builds circuits: the one of the package, or the machine's. */
export type CompilerChoice = "carried" | "machine";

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
  /** The point of the plane under the pointer, between grid points. */
  readonly world: Point | undefined;
  /** Whether the pointer is within reach of a terminal or a wire end. */
  readonly onConnector: boolean;
  readonly gesture: Gesture | undefined;
  /** Where the menu of the right button is open, in pixels of the sheet. */
  readonly menu: Point | undefined;
  readonly clipboard: Fragment | undefined;
  readonly dialog: Dialog;
  /** The run of each project that has one, by its folder. */
  readonly runs: Readonly<Record<string, Run>>;
  readonly results: Area;
  readonly advice: readonly string[];
  /** The forms of the analyses of the catalog, of the drawing whose run dialog is open. */
  readonly forms: readonly AnalysisForm[];
  /** What that drawing lacks for a small-signal analysis. */
  readonly stimulus: Stimulus | undefined;
  /** The largest step of its transient while none is set. */
  readonly step: LargestStep | undefined;
  /** The smallest detail a fast run of it would get. */
  readonly fast: FastDetail | undefined;
  readonly theme: Theme;
  /** The compiler chosen, which a package that carries one keeps. */
  readonly compiler: CompilerChoice;
  /** What the switch puts of the operating point on the sheet. */
  readonly values: ValuesShown;
  /** What the person set it to while a live run was in front; absent until then. */
  readonly liveValues?: ValuesShown | undefined;
  /** Whether a live run draws the analog wires in the colour of their voltage. */
  readonly volts: boolean;
  /** The favourites and the parts last placed. */
  readonly shelf: Shelf;
  /** The folders of the projects opened last, the latest first. */
  readonly recent: readonly string[];
  /** The folder the last project was made in. */
  readonly parent: string;
  /** The element whose first field takes the keys: one just laid, or one pressed twice. */
  readonly naming: { readonly key: string } | undefined;
  /** The report of a crash the person was not yet told of. */
  readonly report: { readonly path: string; readonly text: string } | undefined;
  /** An error to show. */
  readonly notice: string | undefined;
  /** Pixels of the sheet's area. */
  readonly area: Point;
  /** Whether the sheet moves as a painted layer while its view turns; the measure of gestures tries both ways. */
  readonly layered: boolean;
}

/** A tab but for where its sheet is looked at. */
export type Drawn = Omit<Tab, "viewport">;

/** Making and reading states. */
export class States {
  /** The state at start. */
  public static initial(theme: Theme, parent = "~", shelf: Shelf = Shelves.empty()): State {
    return {
      catalog: undefined,
      tabs: [],
      recent: [],
      active: "",
      tool: TOOLS.select,
      dragging: false,
      pointer: undefined,
      world: undefined,
      onConnector: false,
      gesture: undefined,
      menu: undefined,
      clipboard: undefined,
      dialog: { kind: "none" },
      runs: {},
      results: { open: false, full: false, height: 320 },
      advice: [],
      forms: [],
      stimulus: undefined,
      step: undefined,
      fast: undefined,
      theme,
      compiler: "carried",
      values: "off",
      volts: true,
      parent,
      shelf,
      notice: undefined,
      report: undefined,
      naming: undefined,
      area: [900, 600],
      layered: SHEET_LAYERED,
    };
  }

  /** A tab of a project just opened. */
  public static tab(directory: string, design: Design, viewport = new Viewport(), board = Board.of([], "none")): Tab {
    return {
      directory,
      design,
      saved: design,
      history: History.empty(),
      selection: new Set(),
      viewport,
      issues: [],
      inTheWay: [],
      held: {},
      told: {},
      judged: false,
      found: undefined,
      recovery: undefined,
      results: {
        list: [],
        shown: undefined,
        live: undefined,
        instrument: false,
        held: undefined,
        board,
        tools: {},
        operating: undefined,
      },
    };
  }

  /** Whether a job in this state has not ended. */
  public static live(state: JobStatus["state"]): boolean {
    return state === "running" || state === "paused";
  }

  /** The run of the project of `directory`, by default of the one in view. */
  public static run(state: Pick<State, "runs" | "active">, directory = state.active): Run | undefined {
    return state.runs[directory];
  }

  /** The runs with that of the project of `directory` set to `run`, or taken away. */
  public static put(runs: State["runs"], directory: string, run: Run | undefined): State["runs"] {
    const others = Object.entries(runs).filter(([each]) => each !== directory);
    return Object.fromEntries(run === undefined ? others : [...others, [directory, run]]);
  }

  /** The run that the results of the project in view say: a live one on its scope, any other on the results. */
  public static told(state: State): Run | undefined {
    const run = States.run(state);
    const scope = States.active(state)?.results.instrument === true;
    return run !== undefined && (run.live === true) === scope ? run : undefined;
  }

  /** Whether `run` is a live one under way. */
  public static living(run: Run | undefined): boolean {
    return run?.live === true && States.busy(run);
  }

  /** Whether a run is under way. */
  public static busy(run: Run | undefined): boolean {
    return run !== undefined && (run.status === undefined || States.live(run.status.state));
  }

  /** What the list of problems shows: what stood in the way of the save, what is not read, the faults of the drawing. */
  public static problems(tab: Drawn): readonly Issue[] {
    return [...tab.inTheWay, ...States.unread(tab), ...tab.issues];
  }

  /** What was entered in the tables of the drawing and is not in it: refused, or waiting for a choice. */
  public static unread(tab: Drawn): readonly Issue[] {
    return Object.values(tab.held).flatMap((held) => {
      const owner = tab.design.components.find(
        (each) => each.id === held.component && [each.model, each.waveform?.model].includes(held.model),
      );
      if (owner === undefined) {
        return [];
      }
      const message = `${owner.name}, ${held.where}: ${held.said ?? "may be read in more than one way: choose one"}`;
      const nowhere = { at: undefined, wires: [], detail: undefined, offer: undefined };
      return [{ ...nowhere, message, element: owner.name, parts: [owner.name] }];
    });
  }

  /** The tab in view. */
  public static active(state: State): Tab | undefined {
    return state.tabs.find((tab) => tab.directory === state.active);
  }

  /** Whether the drawing or the board of a tab differs from what is on disk. */
  public static changed(tab: Tab): boolean {
    const drawn = tab.design !== tab.saved && JSON.stringify(tab.design) !== JSON.stringify(tab.saved);
    return drawn || Board.dirty(tab.results.board);
  }

  /** Whether a tab has what is not on disk: a change, or an entry that is not read. */
  public static dirty(tab: Tab): boolean {
    return States.changed(tab) || States.unread(tab).length > 0;
  }

  /** The name of a project: its folder's. */
  public static title(directory: string): string {
    return directory.split(/[/\\]/).filter(Boolean).at(-1) ?? directory;
  }
}
