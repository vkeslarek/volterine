/** Opening, saving, closing and analysing projects. */

import { Answers } from "./Answers";
import { Board, type BoardState } from "./Board";
import { BoardDocument } from "./BoardDocument";
import type { Backend } from "./Backend";
import { CatalogReader } from "./Catalog";
import type { Design } from "./Design";
import type { Editing } from "./Editing";
import type { Edits } from "./Edits";
import { Laid } from "./Laid";
import { Sessions, type Session } from "./Session";
import { States, type Tab } from "./State";
import type { Store } from "./Store";
import { TOOLS } from "./Tool";

/** What one save writes: the drawing and the board as they were when it was asked for. */
interface Writing {
  readonly design: Design;
  readonly board: BoardState;
}

/** The saves of one project: one travels, and the newest asked for meanwhile waits for it. */
interface Saving {
  waiting: Writing | undefined;
  /** How the last one ended, once nothing waits. */
  done: Promise<boolean>;
}

/** The projects in the tabs. */
export class Projects {
  /** Where the state is. */
  private readonly store: Store;
  /** The core. */
  private readonly backend: Backend;
  /** For the view of a project just opened. */
  private readonly editing: Editing;
  /** The saves under way, by project. */
  private readonly saving = new Map<string, Saving>();
  /** The projects whose next save writes over the board of a newer Volterine. */
  private readonly replacing = new Set<string>();
  /** The writings of what was looked at under way. */
  private readonly keeping = new Set<Promise<boolean>>();
  /** What was said of the last failed save, by project folder. */
  private readonly failedSaves = new Map<string, string>();

  /** What was open the last time, until it is opened again. */
  private recalled: Session = Sessions.empty();

  /** The edits still on their way. */
  private readonly edits: Edits;

  /** The projects of the state in `store`. */
  public constructor(store: Store, backend: Backend, editing: Editing, edits: Edits) {
    this.edits = edits;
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

  /** Keeps what was open the last time, to be opened again once the catalog is read. */
  public recall(session: Session): void {
    this.recalled = session;
    this.store.set({ recent: session.recent });
  }

  /** Reads the catalog, and opens again what was open; what cannot be opened any more is said when the rest is. */
  public async boot(): Promise<void> {
    await this.attempt(async () => {
      const catalog = CatalogReader.read(await this.backend.call("catalog", {}));
      this.store.set({ catalog });
    });
    const { open, active } = this.recalled;
    this.recalled = Sessions.empty();
    const lost: string[] = [];
    for (const directory of open) {
      if (!(await this.open(directory))) {
        lost.push(this.store.get().notice ?? directory);
      }
    }
    if (this.store.get().tabs.some((tab) => tab.directory === active)) {
      this.activate(active);
    }
    if (lost.length > 0) {
      this.store.set({ notice: lost.join(" ") });
    }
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
    // A drawing on its way to disk may be this project's.
    await this.settled();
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

  /**
   * Writes the design and its source, after any save of the project that is under way; answers once the newest drawing
   * asked for is written, or was not.
   */
  public async save(directory = this.store.get().active): Promise<boolean> {
    // What was typed as the save was asked for is part of it.
    if (this.edits.busy) {
      await this.edits.done();
    }
    const tab = this.store.get().tabs.find((candidate) => candidate.directory === directory);
    const under = this.saving.get(directory);
    if (tab === undefined) {
      return under?.done ?? false;
    }
    if (under !== undefined) {
      under.waiting = { design: tab.design, board: tab.results.board };
      return under.done;
    }
    const saving: Saving = { waiting: { design: tab.design, board: tab.results.board }, done: Promise.resolve(false) };
    this.saving.set(directory, saving);
    saving.done = this.travel(directory, saving);
    return saving.done;
  }

  /** Waits until what was typed is read and in its drawing, or held. */
  public landed(): Promise<void> {
    return this.edits.done();
  }

  /** Waits until no save is under way. */
  public async settled(): Promise<void> {
    await Promise.all([...[...this.saving.values()].map((saving) => saving.done), ...this.keeping]);
  }

  /**
   * Writes, beside no save, what was looked at of each project that has nothing else to save: asked for at once, for the
   * window may be closing.
   */
  public keepViews(): void {
    for (const tab of this.store.get().tabs) {
      if (!States.changed(tab)) {
        this.keepView(tab);
      }
    }
  }

  /** Writes the board of `tab` where only the way it is looked at differs; a file that could not be read stays. */
  private keepView(tab: Tab): void {
    const { board } = tab.results;
    if (!board.looked || board.file === "broken" || board.file === "newer") {
      return;
    }
    const { directory } = tab;
    const asked = { directory, board: BoardDocument.whole(board), boardChanged: false };
    const kept = this.attempt(async () => {
      await this.backend.call("save_board", asked);
    });
    this.keeping.add(kept);
    void kept.finally(() => this.keeping.delete(kept));
  }

  /** Writes the board over the file of a newer Volterine, as the person chose, and saves. */
  public async replaceBoard(directory: string): Promise<void> {
    const results = this.store.get().tabs.find((tab) => tab.directory === directory)?.results;
    this.store.set({ dialog: { kind: "none" } });
    if (results !== undefined) {
      this.store.update({ results: { ...results, board: { ...results.board, file: "read" } } }, directory);
      this.replacing.add(directory);
      await this.save(directory);
    }
  }

  /** Leaves the file of a newer Volterine as it is: what was made of the board here is not to be saved. */
  public keepNewerBoard(directory: string): void {
    const results = this.store.get().tabs.find((tab) => tab.directory === directory)?.results;
    this.store.set({ dialog: { kind: "none" } });
    if (results !== undefined) {
      const board = { ...results.board, saved: results.board.revision, looked: false };
      this.store.update({ results: { ...results, board } }, directory);
    }
  }

  /** Keeps what is said of a save of `directory` that failed, and takes it back when one of them goes well. */
  private tellOfSave(directory: string, went: boolean): void {
    const { notice } = this.store.get();
    if (!went) {
      if (notice !== undefined) this.failedSaves.set(directory, notice);
      return;
    }
    if (notice !== undefined && notice === this.failedSaves.get(directory)) this.store.set({ notice: undefined });
    this.failedSaves.delete(directory);
  }

  /** Sends what waits, one after another; one that failed is told and does not hold up the next. */
  private async travel(directory: string, saving: Saving): Promise<boolean> {
    let went = false;
    while (saving.waiting !== undefined) {
      const writing = saving.waiting;
      saving.waiting = undefined;
      went = await this.attempt(() => this.write(directory, writing));
      this.tellOfSave(directory, went);
    }
    this.saving.delete(directory);
    return went;
  }

  /** One save: the drawing with its source, and the board. */
  private async write(directory: string, { design, board }: Writing): Promise<void> {
    // A board that could not be read is left on disk until the person makes one of their own.
    const changed = Board.dirty(board);
    const unread = board.file === "broken" || board.file === "newer";
    const written =
      changed || (!unread && (board.file !== "none" || board.cards.length > 0 || board.scope !== undefined));
    const replaceBoard = this.replacing.delete(directory);
    const plots = written ? { board: BoardDocument.whole(board), boardChanged: changed, replaceBoard } : {};
    const answer = await this.backend.call("save_project", { directory, design, ...plots });
    const inTheWay = Answers.inTheWay(answer);
    this.store.update({ saved: design, issues: Answers.issues(answer), inTheWay }, directory);
    const results = this.store.get().tabs.find((each) => each.directory === directory)?.results;
    if (results === undefined || !written) {
      return;
    }
    if (answer.field("boardKept").optional((kept) => kept.boolean()) === true) {
      if (changed) {
        this.store.set({ dialog: { kind: "replace-board", directory } });
      }
      return;
    }
    const now = results.board;
    const looked =
      now.looked && (now.cards !== board.cards || now.scroll !== board.scroll || now.scope !== board.scope);
    const saved = { ...now, saved: board.revision, looked, file: "read" as const };
    this.store.update({ results: { ...results, board: saved } }, directory);
  }

  /** Closes a tab; one with changes asks first unless `discard` is set. */
  public close(directory: string, discard = false): void {
    const under = this.saving.get(directory);
    if (!discard && (under !== undefined || this.edits.busy)) {
      void Promise.all([under?.done, this.edits.done()]).then(() => {
        this.close(directory);
      });
      return;
    }
    const { tabs, active, runs } = this.store.get();
    const tab = tabs.find((candidate) => candidate.directory === directory);
    if (tab === undefined) {
      return;
    }
    if (!discard && States.dirty(tab)) {
      this.store.set({ dialog: { kind: "close", directory } });
      return;
    }
    if (discard && States.changed(tab)) {
      // What the person chose not to keep is not offered again.
      void this.attempt(async () => {
        await this.backend.call("drop_recovery", { directory });
      });
    }
    const run = States.run(this.store.get(), directory);
    if (run?.job !== undefined && States.busy(run)) {
      const { job } = run;
      void this.attempt(async () => {
        await this.backend.call("stop_job", { job });
      });
    }
    if (!States.changed(tab)) {
      this.keepView(tab);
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
    const kept = States.put(runs, directory, undefined);
    this.store.set({ tabs: rest, active: next, runs: kept, dialog: { kind: "none" } });
  }

  /** Saves and closes; one that something stood in the way of, or that left an entry out, keeps the tab. */
  public async saveAndClose(directory: string): Promise<void> {
    if (!(await this.save(directory)) || this.store.get().dialog.kind === "replace-board") {
      return;
    }
    const tab = this.store.get().tabs.find((candidate) => candidate.directory === directory);
    if (tab !== undefined && (tab.inTheWay.length > 0 || States.unread(tab).length > 0)) {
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
      const answer = await this.backend.call("analyze", { design: tab.design, directory: tab.directory });
      this.store.update({ issues: Answers.issues(answer) }, tab.directory);
    });
  }

  /** Whether some tab has changes that are not on disk, or a save has not been answered. */
  public unsaved(): boolean {
    return this.saving.size > 0 || this.store.get().tabs.some((tab) => States.dirty(tab));
  }

  /** Adds the project of an answer as a tab, or brings its tab to view. */
  private show(answer: Parameters<typeof Answers.project>[0]): void {
    const project = Answers.project(answer);
    const { tabs } = this.store.get();
    const present = tabs.some((tab) => tab.directory === project.directory);
    const { board, fault } = BoardDocument.opened(answer);
    const opened = {
      ...States.tab(project.directory, project.design, undefined, board),
      recovery: Answers.recovered(answer),
    };
    const added = present ? tabs : [...tabs, opened];
    const recent = Sessions.latest(this.store.get().recent, project.directory);
    this.store.set({ tabs: added, recent, dialog: { kind: "none" } });
    this.activate(project.directory);
    const unread = answer.field("recoveryFault").optional((said) => said.text());
    if (!present && unread !== undefined) {
      this.store.set({ notice: unread });
    }
    if (!present && fault !== undefined) {
      this.store.set({ notice: fault });
    }
    if (!present && project.design.components.length > 0) {
      this.editing.fit();
    }
  }
}
