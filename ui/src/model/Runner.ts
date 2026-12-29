/** The run dialog's settings, a run or a check, and following it: its state and result show in the results area. */

import { Answers, type JobStatus } from "./Answers";
import type { Backend } from "./Backend";
import type { Design, RecordChoice, RunSettings } from "./Design";
import type { Editing } from "./Editing";
import { Offers } from "./Offered";
import type { Projects } from "./Projects";
import type { ResultAnalysis } from "./ResultAnswers";
import type { Results } from "./Results";
import { States } from "./State";
import type { Store } from "./Store";

/** Milliseconds between two looks at a job. */
const POLL = 100;

/** Runs of the project in view. */
export class Runner {
  /** Where the state is. */
  private readonly store: Store;
  /** The core. */
  private readonly backend: Backend;
  /** For saving before a run. */
  private readonly projects: Projects;

  /** For the wire in hand, which a run lets go. */
  private readonly editing: Editing;

  /** For what a run makes. */
  private readonly results: Results;

  /** Runs over the state in `store`. */
  public constructor(store: Store, backend: Backend, projects: Projects, results: Results, editing: Editing) {
    this.editing = editing;
    this.results = results;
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
      this.revise({ ...tab.design, run: { ...tab.design.run, ...changes } });
    }
  }

  /** Sets what a run records; nothing leaves it to the number of nets. */
  public record(choice: RecordChoice | undefined): void {
    const tab = this.store.tab();
    if (tab !== undefined) {
      const { analysis, temperature, transient, ac, dc } = tab.design.run;
      const settings = { analysis, temperature, transient, ac, dc };
      const next = choice === undefined ? settings : { ...settings, record: choice };
      this.revise({ ...tab.design, run: next });
    }
  }

  /**
   * Takes `design`, which changes the settings of the runs alone: a converter offered for the drawing still is, and
   * carries them.
   */
  private revise(design: Design): void {
    const { tool } = this.store.get();
    const before = this.store.tab()?.design;
    if (tool.kind === "wire" && tool.offer !== undefined && tool.offer.over === before) {
      this.store.set({ tool: { ...tool, offer: Offers.rebased(tool.offer, design) } });
    }
    this.store.update({ design });
  }

  /**
   * Saves and starts a run, or a check, and follows it to its end in the results area; the dialog closes. A run under
   * way is ended first. A run does `again` when it is given, else the analysis of the settings.
   */
  public async start(command: "start_run" | "start_check", again?: ResultAnalysis): Promise<void> {
    const directory = this.store.get().active;
    if (this.store.tab() === undefined) {
      return;
    }
    await this.cancel();
    const checking = command === "start_check";
    const asked = { directory, checking, analysis: undefined, job: undefined, status: undefined };
    this.store.set({ run: asked, notice: undefined, dialog: { kind: "none" } });
    this.editing.releaseWire();
    this.results.area({ open: true });
    this.store.update({ found: undefined }, directory);
    const went = await this.projects.attempt(async () => {
      if (!(await this.projects.save(directory))) {
        this.store.set({ run: undefined });
        return;
      }
      const asking = again === undefined ? { directory } : { directory, analysis: again };
      const { job, analysis } = Answers.job(await this.backend.call(command, asking));
      // Another run, or the closing of the tab, may have come while this one was asked for.
      if (this.store.get().run !== asked) {
        await this.backend.call("cancel_job", { job });
        return;
      }
      this.store.set({ run: { directory, checking, analysis, job, status: undefined } });
      // The one time the run changes what is in view: in its own project, at its start.
      if (analysis !== undefined) {
        this.results.show(analysis, directory);
      }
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
      await this.results.refresh(run.directory);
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
      const run = this.store.get().run;
      if (run?.job !== job) {
        return;
      }
      this.store.set({ run: { ...run, status } });
      // A run refused before it began has no analysis, and still marks the operating point as followed by a failure.
      if (run.analysis !== undefined || status.state === "failed") {
        await this.results.refresh(directory);
      }
    } while (status.state === "running");
    const design = this.store.get().tabs.find((tab) => tab.directory === directory)?.design;
    if (status.state === "failed" && design !== undefined) {
      this.store.update({ found: { design, issues: status.issues } }, directory);
    }
  }
}
