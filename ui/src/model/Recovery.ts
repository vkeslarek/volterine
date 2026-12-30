/** The copy of a drawing changed and not saved: handed to the core a while after a change and as the window closes. */

import type { Backend } from "./Backend";
import type { Design } from "./Design";
import { States, type Tab } from "./State";
import type { Store } from "./Store";

/** How long after a change the drawing is handed over, in milliseconds. */
const WAIT = 30_000;

/** Runs `work` after `wait` milliseconds. */
export type Later = (work: () => void, wait: number) => void;

/** Keeps the copies, and answers the offer of one. */
export class Recovery {
  /** Where the state is. */
  private readonly store: Store;
  /** The core. */
  private readonly backend: Backend;
  /** The clock. */
  private readonly later: Later;
  /** The drawing each copy on disk holds, by project, for the copies of this window. */
  private readonly handed = new Map<string, Design>();
  /** Whether a handing is waited for. */
  private waiting = false;

  /** The copies of the projects of `store`, handed over by the clock `later`. */
  public constructor(store: Store, backend: Backend, later: Later = (work, wait) => void setTimeout(work, wait)) {
    this.store = store;
    this.backend = backend;
    this.later = later;
  }

  /** Follows the drawings; answers how to stop. */
  public watch(): () => void {
    return this.store.api.subscribe((state, before) => {
      if (state.tabs === before.tabs) {
        return;
      }
      this.forget();
      if (!this.waiting && this.due().length > 0) {
        this.waiting = true;
        this.later(() => {
          this.waiting = false;
          void this.hand();
        }, WAIT);
      }
    });
  }

  /** Hands over every drawing that is not on disk and was not handed over as it is. */
  public async hand(): Promise<void> {
    await Promise.all(
      this.due().map(async ({ directory, design }) => {
        this.handed.set(directory, design);
        await this.ask("keep_recovery", { directory, design });
      }),
    );
  }

  /** Carries out `command`; what goes wrong is told. */
  private async ask(command: string, given: Readonly<Record<string, unknown>>): Promise<void> {
    try {
      await this.backend.call(command, given);
    } catch (error) {
      this.store.set({ notice: error instanceof Error ? error.message : String(error) });
    }
  }

  /** Removes the copy of a drawing that is again as it is on disk, saved or undone, after the copy was made. */
  private forget(): void {
    for (const { directory } of this.stale()) {
      this.handed.delete(directory);
      void this.ask("drop_recovery", { directory });
    }
  }

  /**
   * Puts the drawing kept of `directory` on its sheet, as a change that undo takes back. The copy stays until the
   * drawing is saved: until then it is the only one.
   */
  public take(directory: string): void {
    const tab = this.store.get().tabs.find((each) => each.directory === directory);
    if (tab?.recovery !== undefined) {
      const history = tab.history.changed(tab.design);
      this.store.update({ design: tab.recovery.design, history, recovery: undefined }, directory);
      this.handed.set(directory, tab.recovery.design);
    }
  }

  /** Leaves the drawing kept of `directory`, which is not offered again. */
  public async leave(directory: string): Promise<void> {
    this.store.update({ recovery: undefined }, directory);
    await this.backend.call("drop_recovery", { directory });
  }

  /** The tabs with a copy of another drawing than theirs. */
  private stale(): Tab[] {
    return this.store.get().tabs.filter((tab) => {
      const handed = this.handed.get(tab.directory);
      return handed !== undefined && handed !== tab.design && !States.changed(tab);
    });
  }

  /** The tabs whose drawing is to be handed over. */
  private due(): Tab[] {
    return this.store.get().tabs.filter((tab) => tab.design !== this.handed.get(tab.directory) && States.changed(tab));
  }
}
