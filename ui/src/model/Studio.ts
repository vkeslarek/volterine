/** The studio: the state and everything that changes it. */

import { Closing } from "./Closing";
import { Fast } from "./Fast";
import { Edits } from "./Edits";
import { TableEntry } from "./TableEntry";
import { TableFiles } from "./TableFiles";
import type { Backend } from "./Backend";
import { Computing } from "./Computing";
import { Editing } from "./Editing";
import { Exporting } from "./Exporting";
import { Installation } from "./Installation";
import { Keeping } from "./Keeping";
import { Keyboard } from "./Keyboard";
import { Pointing } from "./Pointing";
import { Projects } from "./Projects";
import { Recovery } from "./Recovery";
import { Results } from "./Results";
import { PlotHover } from "./PlotHover";
import { Runner } from "./Runner";
import type { Shelf } from "./Shelf";
import type { Theme } from "./State";
import { Store } from "./Store";

/** One window's worth of editor. */
export class Studio {
  /** The state. */
  public readonly store: Store;
  /** The core. */
  public readonly backend: Backend;
  /** Edits of the drawing. */
  public readonly editing: Editing;
  /** The pointer. */
  public readonly pointing: Pointing;
  /** The keys. */
  public readonly keyboard: Keyboard;
  /** The tabs. */
  public readonly projects: Projects;
  /** What is kept between windows. */
  public readonly keeping: Keeping;
  /** What is installed and kept on the machine. */
  public readonly installation: Installation;
  /** The copies of drawings not saved. */
  public readonly recovery: Recovery;
  /** The runs. */
  public readonly runner: Runner;
  /** The results. */
  public readonly results: Results;
  /** Closing and naming them. */
  public readonly closing: Closing;
  /** Expressions and measurements over the results. */
  public readonly computing: Computing;
  /** Results taken out to files. */
  public readonly exporting: Exporting;
  /** The pointer over the plot, for the keys that act there. */
  public readonly hover: PlotHover;
  /** The files of tables. */
  public readonly tables: TableFiles;
  /** What is typed, pasted and chosen for them. */
  public readonly entries: TableEntry;

  /** A studio over `backend`. */
  public constructor(backend: Backend, theme: Theme = "system", parent?: string, shelf?: Shelf) {
    this.store = new Store(theme, parent, shelf);
    this.backend = backend;
    const edits = new Edits();
    this.editing = new Editing(this.store, edits);
    this.projects = new Projects(this.store, backend, this.editing, edits);
    this.keeping = new Keeping(this.store, backend, this.projects);
    this.installation = new Installation(backend);
    this.recovery = new Recovery(this.store, backend);
    this.results = new Results(this.store, backend, this.projects);
    this.computing = new Computing(backend);
    this.exporting = new Exporting(backend, this.projects);
    this.hover = new PlotHover(this.store, this.results);
    this.tables = new TableFiles(this.store, backend);
    this.entries = new TableEntry(this.store, this.tables, edits);
    this.pointing = new Pointing(this.store, this.editing, this.results);
    this.runner = new Runner(this.store, backend, this.projects, this.results, this.editing, () =>
      Fast.columns(this.hover.seen(), typeof window === "undefined" ? 1 : window.devicePixelRatio),
    );
    this.closing = new Closing(this.store, backend, this.projects, this.results, this.runner);
    this.keyboard = new Keyboard(this.store, this.editing, this.pointing, {
      save: () => {
        void this.projects.save();
      },
      run: () => {
        void this.runner.open();
      },
      runAgain: () => {
        void this.runner.start("start_run");
      },
      results: this.results,
      plot: this.hover,
    });
  }
}
