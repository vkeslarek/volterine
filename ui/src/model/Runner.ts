/** The run dialog: its settings, a run or a check, and what came of it. */

import { Answers, type JobStatus } from "./Answers";
import type { Backend } from "./Backend";
import type { RunSettings } from "./Design";
import type { Projects } from "./Projects";
import { States } from "./State";
import type { Store } from "./Store";

/** Milliseconds between two looks at a job. */
const POLL = 250;

/** Runs of the project in view. */
export class Runner {
  /** Where the state is. */
  private readonly store: Store;
  /** The core. */
  private readonly backend: Backend;
  /** For saving before a run. */
  private readonly projects: Projects;

  /** Runs over the state in `store`. */
  public constructor(store: Store, backend: Backend, projects: Projects) {
    this.store = store;
    this.backend = backend;
    this.projects = projects;
  }

  /** Opens the dialog and asks about the toolchain. */
  public async open(): Promise<void> {
    if (this.store.tab() === undefined) {
      return;
    }
    this.store.set({ dialog: { kind: "run" }, notice: undefined });
    await this.projects.attempt(async () => {
      this.store.set({ advice: Answers.advice(await this.backend.call("toolchain", {})) });
    });
  }

  /** Changes the settings; they are part of the design and not a step of its history. */
  public settings(changes: Partial<RunSettings>): void {
    const tab = this.store.tab();
    if (tab !== undefined) {
      this.store.update({ design: { ...tab.design, run: { ...tab.design.run, ...changes } } });
    }
  }

  /** Saves and starts a run, or a check, and follows it to its end. A run under way is ended first. */
  public async start(command: "start_run" | "start_check"): Promise<void> {
    const directory = this.store.get().active;
    await this.cancel();
    const asked = { directory, job: undefined, status: undefined };
    this.store.set({ run: asked, notice: undefined });
    this.store.update({ found: undefined }, directory);
    const went = await this.projects.attempt(async () => {
      if (!(await this.projects.save(directory))) {
        this.store.set({ run: undefined });
        return;
      }
      const job = Answers.job(await this.backend.call(command, { directory }));
      // Another run, or the closing of the tab, may have come while this one was asked for.
      if (this.store.get().run !== asked) {
        await this.backend.call("cancel_job", { job });
        return;
      }
      this.store.set({ run: { directory, job, status: undefined } });
      await this.follow(directory, job);
    });
    if (!went) {
      this.store.set({ run: undefined });
    }
  }

  /** Stops the run. */
  public async cancel(): Promise<void> {
    const { run } = this.store.get();
    if (run?.job !== undefined && States.busy(run)) {
      await this.projects.attempt(async () => {
        await this.backend.call("cancel_job", { job: run.job });
      });
    }
  }

  /** Looks at the job until it ends or another takes its place. */
  private async follow(directory: string, job: number): Promise<void> {
    let status: JobStatus | undefined;
    do {
      await new Promise((resolve) => setTimeout(resolve, status === undefined ? 20 : POLL));
      if (this.store.get().run?.job !== job) {
        return;
      }
      status = Answers.status(await this.backend.call("poll_job", { job }));
      this.store.set({ run: { directory, job, status } });
    } while (status.state === "running");
    const design = this.store.get().tabs.find((tab) => tab.directory === directory)?.design;
    if (status.state === "failed" && design !== undefined) {
      this.store.update({ found: { design, issues: status.issues } }, directory);
    }
  }
}
