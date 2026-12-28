/** The studio: the state and everything that changes it. */

import type { Backend } from "./Backend";
import { Editing } from "./Editing";
import { Keyboard } from "./Keyboard";
import { Pointing } from "./Pointing";
import { Projects } from "./Projects";
import { Runner } from "./Runner";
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
  /** The runs. */
  public readonly runner: Runner;

  /** A studio over `backend`. */
  public constructor(backend: Backend, theme: Theme = "system", parent?: string) {
    this.store = new Store(theme, parent);
    this.backend = backend;
    this.editing = new Editing(this.store);
    this.pointing = new Pointing(this.store, this.editing);
    this.projects = new Projects(this.store, backend, this.editing);
    this.runner = new Runner(this.store, backend, this.projects);
    this.keyboard = new Keyboard(
      this.store,
      this.editing,
      this.pointing,
      () => {
        void this.projects.save();
      },
      () => {
        void this.runner.open();
      },
    );
  }
}
