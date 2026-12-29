/** Opening, saving, closing and analysing projects. */

import { Answers } from "./Answers";
import { Board } from "./Board";
import { BoardDocument } from "./BoardDocument";
import type { Backend } from "./Backend";
import { CatalogReader } from "./Catalog";
import type { Editing } from "./Editing";
import { Laid } from "./Laid";
import { States } from "./State";
import type { Store } from "./Store";
import { TOOLS } from "./Tool";

/** The projects in the tabs. */
export class Projects {
  /** Where the state is. */
  private readonly store: Store;
  /** The core. */
  private readonly backend: Backend;
  /** For the view of a project just opened. */
  private readonly editing: Editing;

  /** The projects of the state in `store`. */
  public constructor(store: Store, backend: Backend, editing: Editing) {
    this.store = store;
    this.backend = backend;
    this.editing = editing;
  }

  /** What an error says. */
  public static said(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }

  /** Runs `work` and shows its refusal as the notice; answers whether it went well. */
  public async attempt(work: () => Promise<void>): Promise<boolean> {
    try {
      await work();
      return true;
    } catch (error) {
      this.store.set({ notice: Projects.said(error) });
      return false;
    }
  }

  /** Reads the catalog. */
  public async boot(): Promise<void> {
    await this.attempt(async () => {
      const catalog = CatalogReader.read(await this.backend.call("catalog", {}));
      this.store.set({ catalog });
    });
  }

  /** Makes a project `name` in `parent` and opens it. */
  public async create(parent: string, name: string): Promise<boolean> {
    return this.attempt(async () => {
      this.show(await this.backend.call("create_project", { parent, name }));
      this.store.set({ parent });
    });
  }

  /** Opens the project of `directory`; one that is open already is brought to view. */
  public async open(directory: string): Promise<boolean> {
    return this.attempt(async () => {
      this.show(await this.backend.call("open_project", { directory }));
    });
  }

  /** Brings a tab to view. */
  public activate(directory: string): void {
    const { active, notice } = this.store.get();
    // What was said of one drawing by name holds with another in view; the rest does not.
    this.store.set({ notice: Laid.namesDrawing(notice) ? notice : undefined });
    this.editing.release(TOOLS.select, { title: active === directory ? undefined : States.title(active) });
    this.store.set({ active: directory, gesture: undefined });
  }

  /** Writes the design and its source. */
  public async save(directory = this.store.get().active): Promise<boolean> {
    const tab = this.store.get().tabs.find((candidate) => candidate.directory === directory);
    if (tab === undefined) {
      return false;
    }
    return this.attempt(async () => {
      const { board } = tab.results;
      // A board that could not be read is left on disk until the person makes one of their own.
      const left = board.file === "broken" && board.revision === 0;
      const written = !left && (board.file !== "none" || board.cards.length > 0 || Board.dirty(board));
      const plots = written ? { board: BoardDocument.written(board.cards) } : {};
      const answer = await this.backend.call("save_project", { directory, design: tab.design, ...plots });
      const inTheWay = Answers.inTheWay(answer);
      this.store.update({ saved: tab.design, issues: Answers.issues(answer), inTheWay }, directory);
      const results = this.store.get().tabs.find((each) => each.directory === directory)?.results;
      if (results !== undefined && written) {
        const saved = { ...results.board, saved: board.revision, file: "read" as const };
        this.store.update({ results: { ...results, board: saved } }, directory);
      }
    });
  }

  /** Closes a tab; one with changes asks first unless `discard` is set. */
  public close(directory: string, discard = false): void {
    const { tabs, active, run } = this.store.get();
    const tab = tabs.find((candidate) => candidate.directory === directory);
    if (tab === undefined) {
      return;
    }
    if (!discard && States.dirty(tab)) {
      this.store.set({ dialog: { kind: "close", directory } });
      return;
    }
    if (run?.directory === directory && run.job !== undefined && States.busy(run)) {
      const { job } = run;
      void this.attempt(async () => {
        await this.backend.call("cancel_job", { job });
      });
    }
    void this.attempt(async () => {
      await this.backend.call("close_project", { directory });
    });
    if (active === directory) {
      // What is said is of what is on disk: pieces that were never saved go with the tab.
      this.editing.releaseWire({ drawing: tab.saved, title: States.title(directory) });
    }
    const rest = tabs.filter((candidate) => candidate !== tab);
    const next = active === directory ? (rest.at(-1)?.directory ?? "") : active;
    const kept = run?.directory === directory ? undefined : run;
    this.store.set({ tabs: rest, active: next, run: kept, dialog: { kind: "none" } });
  }

  /** Saves and closes; a save that something stood in the way of keeps the tab, so that it is read. */
  public async saveAndClose(directory: string): Promise<void> {
    if (!(await this.save(directory))) {
      return;
    }
    const tab = this.store.get().tabs.find((candidate) => candidate.directory === directory);
    if (tab !== undefined && tab.inTheWay.length > 0) {
      this.store.set({ active: directory, dialog: { kind: "none" } });
      return;
    }
    this.close(directory, true);
  }

  /** Asks for the faults of the drawing in view. */
  public async analyze(): Promise<void> {
    const tab = this.store.tab();
    if (tab === undefined) {
      return;
    }
    await this.attempt(async () => {
      const answer = await this.backend.call("analyze", { design: tab.design });
      this.store.update({ issues: Answers.issues(answer) }, tab.directory);
    });
  }

  /** Whether some tab has changes that are not on disk. */
  public unsaved(): boolean {
    return this.store.get().tabs.some((tab) => States.dirty(tab));
  }

  /** Adds the project of an answer as a tab, or brings its tab to view. */
  private show(answer: Parameters<typeof Answers.project>[0]): void {
    const project = Answers.project(answer);
    const { tabs } = this.store.get();
    const present = tabs.some((tab) => tab.directory === project.directory);
    const { board, fault } = BoardDocument.opened(answer);
    const added = present ? tabs : [...tabs, States.tab(project.directory, project.design, undefined, board)];
    this.store.set({ tabs: added, dialog: { kind: "none" } });
    this.activate(project.directory);
    if (!present && fault !== undefined) {
      this.store.set({ notice: fault });
    }
    if (!present && project.design.components.length > 0) {
      this.editing.fit();
    }
  }
}
