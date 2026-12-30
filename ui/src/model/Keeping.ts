/** What the person had open and how the window looks, kept by the core between windows. */

import type { Backend } from "./Backend";
import type { Projects } from "./Projects";
import { Sessions, type Session } from "./Session";
import { THEMES, type CompilerChoice, type Theme } from "./State";
import type { Store } from "./Store";

/** Reads the settings once, and writes them as they change. */
export class Keeping {
  /** Where the state is. */
  private readonly store: Store;
  /** The core. */
  private readonly backend: Backend;
  /** The tabs, which open again what was open. */
  private readonly projects: Projects;
  /** The reading, started once. */
  private reading: Promise<void> | undefined;
  /** Whether what was kept has been taken: until then nothing is written over it. */
  private taken = false;
  /** The writes, one after another, so that the last asked for is the last on disk. */
  private written: Promise<unknown> = Promise.resolve();

  /** The settings of the state in `store`. */
  public constructor(store: Store, backend: Backend, projects: Projects) {
    this.store = store;
    this.backend = backend;
    this.projects = projects;
  }

  /** Takes what was kept, then reads the catalog and opens again what was open. */
  public async start(): Promise<void> {
    let said: string | undefined;
    this.reading ??= this.projects
      .attempt(async () => {
        said = await this.take();
      })
      .then(() => undefined);
    await this.reading;
    await this.projects.boot();
    if (said !== undefined) {
      this.store.set({ notice: said });
    }
  }

  /** Writes what is open, the colours and the compiler, once what was kept has been taken. */
  public keep(session: Session, theme: Theme, compiler: CompilerChoice): void {
    if (!this.taken) {
      return;
    }
    const settings = { ...session, theme, compiler };
    this.written = this.written.then(() =>
      this.projects.attempt(async () => {
        await this.backend.call("keep_settings", { settings });
      }),
    );
  }

  /** Settles when the writes asked for so far have ended. */
  public async settled(): Promise<void> {
    await this.written;
  }

  /** Puts what was kept in the state; answers what is to be told of the file. */
  private async take(): Promise<string | undefined> {
    const answer = await this.backend.call("settings", {});
    const kept = answer.field("settings");
    this.projects.recall(Sessions.read(kept));
    const chosen = kept.field("theme").text();
    this.store.set({ theme: THEMES.find((each) => each === chosen) ?? "system" });
    const compiler = kept.field("compiler").optional((said) => said.text());
    this.store.set({ compiler: compiler === "machine" ? "machine" : "carried" });
    const offered = answer.field("projects").optional((folder) => folder.text());
    if (offered !== undefined && this.store.get().parent === "~") {
      this.store.set({ parent: offered });
    }
    const report = answer.field("report").optional((found) => ({
      path: found.field("path").text(),
      text: found.field("text").text(),
    }));
    this.store.set({ report });
    this.taken = true;
    return answer.field("notice").optional((notice) => notice.text());
  }
}
