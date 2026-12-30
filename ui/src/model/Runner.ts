/** The run dialog's settings, a run or a check, and following it: its state and result show in the results area. */

import type { Analysis } from "./Design";
import { Answers, type Issue, type JobStatus } from "./Answers";
import type { Backend } from "./Backend";
import type { Design, RecordChoice, RunSettings } from "./Design";
import type { Editing } from "./Editing";
import { Fast } from "./Fast";
import { Forms } from "./Forms";
import { Offers } from "./Offered";
import type { Projects } from "./Projects";
import { DIVISIONS } from "./Scope";
import type { ResultAnalysis } from "./ResultAnswers";
import type { Results } from "./Results";
import { ANALYSIS_TITLES } from "./RunWords";
import { States, type Run } from "./State";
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

  /** The device pixels across the widest plot of the transient, when one is laid out. */
  private readonly columns: () => number | undefined;

  /** Runs over the state in `store`, a fast one made for the plot `columns` tells of. */
  public constructor(
    store: Store,
    backend: Backend,
    projects: Projects,
    results: Results,
    editing: Editing,
    columns: () => number | undefined,
  ) {
    this.columns = columns;
    this.editing = editing;
    this.results = results;
    this.store = store;
    this.backend = backend;
    this.projects = projects;
  }

  /** Opens the dialog, on the field of `fault` when it is given one, and asks about the toolchain. */
  public async open(fault?: Issue): Promise<void> {
    if (this.store.tab() === undefined) {
      return;
    }
    const unknown = { forms: [], step: undefined, stimulus: undefined, fast: undefined };
    this.store.set({ dialog: { kind: "run", fault }, ...unknown, notice: undefined });
    await this.forms();
    await this.projects.attempt(async () => {
      this.store.set({ advice: Answers.advice(await this.backend.call("toolchain", {})) });
    });
  }

  /** Fills the forms again, after the dialog changed the drawing itself. */
  public refill(): void {
    void this.forms();
  }

  /** Changes the settings; they are part of the design and not a step of its history. */
  public settings(changes: Partial<RunSettings>): void {
    const tab = this.store.tab();
    if (tab !== undefined) {
      this.revise({ ...tab.design, run: { ...tab.design.run, ...changes } });
    }
  }

  /** Fills the forms of the analyses of the catalog from the drawing in view. */
  private async forms(): Promise<void> {
    const tab = this.store.tab();
    if (tab === undefined) {
      return;
    }
    await this.projects.attempt(async () => {
      const asking = { design: tab.design, ...this.wide() };
      const answer = await this.backend.call("analysis_forms", asking);
      // The answer of a drawing that changed since is left to the one asked for it.
      if (this.store.tab()?.design === tab.design) {
        this.store.set({
          forms: Forms.read(answer),
          step: Forms.step(answer),
          stimulus: Forms.stimulus(answer),
          fast: Fast.detail(answer),
        });
      }
    });
  }

  /** Runs the transient once more, precisely; the choice of the project stays. */
  public async precisely(): Promise<void> {
    await this.start("start_run", ["transient"], true);
  }

  /** Chooses a fast or a precise transient; nothing where a run does none. */
  public hurry(fast: boolean): void {
    const run = this.store.tab()?.design.run;
    if (run !== undefined && Fast.applies(run)) {
      this.settings({ transient: Fast.set(run, fast) });
    }
  }

  /** The columns of the plot, as a command takes them. */
  private wide(): { columns?: number } {
    const columns = this.columns();
    return columns === undefined ? {} : { columns };
  }

  /** Sets what a run records; nothing leaves it to the number of nets. */
  public record(choice: RecordChoice | undefined): void {
    const tab = this.store.tab();
    if (tab !== undefined) {
      const { analysis, temperature, transient, ac, dc, ticked, fields } = tab.design.run;
      const settings = {
        analysis,
        temperature,
        transient,
        ac,
        dc,
        ...(ticked === undefined ? {} : { ticked }),
        ...(fields === undefined ? {} : { fields }),
      };
      const next = choice === undefined ? settings : { ...settings, record: choice };
      this.revise({ ...tab.design, run: next });
    }
  }

  /**
   * Takes `design`, which changes the settings of the runs alone: a converter offered for the drawing still is, and
   * carries them.
   */
  private revise(design: Design): void {
    const { tool, dialog } = this.store.get();
    const before = this.store.tab()?.design;
    if (tool.kind === "wire" && tool.offer !== undefined && tool.offer.over === before) {
      this.store.set({ tool: { ...tool, offer: Offers.rebased(tool.offer, design) } });
    }
    this.store.update({ design });
    // What was at fault has been changed.
    if (dialog.kind === "run" && dialog.fault !== undefined) {
      this.store.set({ dialog: { kind: "run" } });
    }
    if (dialog.kind === "run") {
      void this.forms();
    }
  }

  /** Starts a live run: the transient, going until it is stopped, on its scope; or stops the one that goes. */
  public async live(): Promise<void> {
    const state = this.store.get();
    if (States.living(States.run(state))) {
      await this.stop();
      return;
    }
    if (await this.mend(state.active, ["transient"], true)) {
      return;
    }
    // One live run at a time: the one of another project is stopped, and it is said.
    const other = Object.values(state.runs).find((run) => States.living(run));
    if (other !== undefined) {
      await this.stop(other.directory);
    }
    const said = other === undefined ? undefined : `The live run of ${States.title(other.directory)} was stopped.`;
    await this.start("start_run", ["transient"], false, true, said);
  }

  /**
   * Saves and starts a run, or a check, and follows it to its end in the results area; the dialog closes. A run under
   * way is ended first. A run does `again` when it is given, else the ticked analyses one after the other: the fault of
   * one stops none of the others. Cancelling one keeps the rest to be run.
   */
  public async start(
    command: "start_run" | "start_check",
    again?: readonly ResultAnalysis[],
    precise = false,
    live = false,
    said?: string,
  ): Promise<void> {
    const directory = this.store.get().active;
    const tab = this.store.tab();
    if (tab === undefined) {
      return;
    }
    const checking = command === "start_check";
    const queue = checking ? [undefined] : (again ?? Forms.ticked(tab.design.run));
    // A field that is empty or unreadable is found before anything starts, which leaves every result as it is.
    if (!checking && !live && (await this.mend(directory, queue, false))) {
      return;
    }
    // A run of what the setup says may make none, and then a live run goes on: the core stops it when one is made.
    const unless = command === "start_run" && again === undefined && !precise && !live;
    if (!(unless && States.living(this.at(directory)))) {
      await this.stop(directory);
    }
    if (await this.unread(directory, checking)) {
      return;
    }
    const failed: Issue[] = [];
    let elapsed = 0;
    this.store.update({ found: undefined, judged: true }, directory);
    this.results.same(undefined, directory);
    // The tab of the analysis the setup stands on comes to the front.
    const chosen = queue.find((each) => each === tab.design.run.analysis) ?? queue[0];
    for (const [place, analysis] of queue.entries()) {
      const way = { precise, live, said, unless };
      const status = await this.one(directory, command, analysis, analysis === chosen, way);
      // Replaced by another run, or refused as a whole: the rest is not done.
      if (status === undefined) {
        return;
      }
      if (status.state === "cancelled") {
        this.leave(directory, queue.slice(place + 1));
        return;
      }
      elapsed += status.elapsed;
      const title = queue.length > 1 && analysis !== undefined ? `${ANALYSIS_TITLES[analysis]}: ` : "";
      failed.push(...status.issues.map((issue) => ({ ...issue, message: `${title}${issue.message}` })));
    }
    this.sum(directory, failed, elapsed);
  }

  /**
   * Opens the setup at the first field that keeps the analyses of `queue`, or a live run, from starting; answers
   * whether there is one.
   */
  private async mend(directory: string, queue: readonly (Analysis | undefined)[], live: boolean): Promise<boolean> {
    const tab = this.store.get().tabs.find((each) => each.directory === directory);
    let fault: Issue | undefined;
    await this.projects.attempt(async () => {
      const analyses = queue.filter((analysis) => analysis !== undefined);
      const answer = await this.backend.call("settings_faults", { design: tab?.design, analyses, live });
      [fault] = Answers.issues(answer);
    });
    if (fault?.setting === undefined || this.store.get().active !== directory) {
      return false;
    }
    this.settings({ analysis: fault.setting.analysis });
    await this.open(fault);
    return true;
  }

  /** Saves, and ends a run before it begins when a table was given what it has not read; answers whether it did. */
  private async unread(directory: string, checking: boolean): Promise<boolean> {
    await this.projects.landed();
    const tab = this.store.get().tabs.find((each) => each.directory === directory);
    const issues = tab === undefined ? [] : States.unread(tab);
    if (tab === undefined || issues.length === 0) {
      return false;
    }
    const status: JobStatus = { state: "failed", stage: "", elapsed: 0, share: undefined, issues };
    this.put(directory, { directory, checking, analysis: undefined, job: undefined, status });
    this.store.set({
      notice: undefined,
      dialog: { kind: "none" },
    });
    this.editing.releaseWire();
    this.results.area({ open: true });
    this.store.update({ found: { design: tab.design, issues } }, directory);
    await this.projects.save(directory);
    return true;
  }

  /** Notes on the run cancelled what was asked for with it and is not run. */
  private leave(directory: string, rest: readonly (ResultAnalysis | undefined)[]): void {
    const run = this.at(directory);
    const left = rest.filter((analysis) => analysis !== undefined);
    if (run !== undefined && left.length > 0) {
      this.put(directory, { ...run, left });
    }
  }

  /** Ends the queue of a run: its faults are those of every analysis of it, on the drawing as it is. */
  private sum(directory: string, failed: readonly Issue[], elapsed: number): void {
    const run = this.at(directory);
    if (run?.status === undefined || failed.length === 0) {
      return;
    }
    const status: JobStatus = { ...run.status, state: "failed", elapsed, issues: failed };
    this.put(directory, { ...run, status });
    const design = this.store.get().tabs.find((each) => each.directory === directory)?.design;
    if (design !== undefined) {
      this.store.update({ found: { design, issues: failed } }, directory);
    }
  }

  /** One job of a run, followed to its end; answers how it ended, or nothing when it did not. */
  private async one(
    directory: string,
    command: "start_run" | "start_check",
    again: ResultAnalysis | undefined,
    first: boolean,
    way: {
      readonly precise: boolean;
      readonly live: boolean;
      readonly said: string | undefined;
      readonly unless: boolean;
    },
  ): Promise<JobStatus | undefined> {
    const checking = command === "start_check";
    const { precise, live } = way;
    const asked = { directory, checking, live, analysis: undefined, job: undefined, status: undefined };
    // A live run left to go keeps its place until a run is known to be made.
    const living = way.unless && States.living(this.at(directory)) ? this.at(directory)?.job : undefined;
    if (living === undefined) {
      this.put(directory, asked);
    }
    this.store.set({ notice: way.said, dialog: { kind: "none" } });
    this.editing.releaseWire();
    this.results.area({ open: true });
    let ended: JobStatus | undefined;
    const went = await this.projects.attempt(async () => {
      if (!(await this.projects.save(directory))) {
        this.put(directory, undefined);
        return;
      }
      const named = again === undefined ? { directory } : { directory, analysis: again };
      const asking = {
        ...named,
        ...this.wide(),
        ...(precise ? { precise } : {}),
        ...(way.unless ? { unlessSame: true } : {}),
        ...(live ? { live, ...this.screen(directory) } : {}),
      };
      const { job, analysis, same } = Answers.job(await this.backend.call(command, asking));
      // Another run, or the closing of the tab, may have come while this one was asked for.
      if (living === undefined ? this.at(directory) !== asked : this.at(directory)?.job !== living) {
        if (job !== undefined) {
          await this.backend.call("cancel_job", { job });
        }
        return;
      }
      if (job === undefined) {
        if (living === undefined) {
          this.put(directory, undefined);
        }
        this.stands(directory, analysis, same, first);
        ended = { state: "done", stage: "", elapsed: 0, share: undefined, issues: [] };
        return;
      }
      if (living !== undefined) {
        await this.stop(directory);
      }
      this.put(directory, { directory, checking, live, analysis, job, status: undefined });
      if (analysis !== undefined && !live) {
        this.results.expect(analysis, directory);
      }
      // The one time the run changes what is in view: in its own project, at its start.
      // A live run has its scope also when it cannot start: what stood in the way is said there.
      if (first && live) {
        this.results.watch(directory);
      } else if (first && analysis !== undefined) {
        this.results.show(analysis, directory);
      }
      ended = await this.follow(directory, job);
    });
    if (!went && living === undefined) {
      this.put(directory, undefined);
    }
    return ended;
  }

  /** Brings the result of `run`, which stands for the one asked, to the front when `first`, and says so. */
  private stands(
    directory: string,
    analysis: ResultAnalysis | undefined,
    run: string | undefined,
    first: boolean,
  ): void {
    const tab = this.store.get().tabs.find((each) => each.directory === directory);
    const number = tab?.results.list.find((each) => each.run === run)?.number;
    if (first && analysis !== undefined) {
      this.results.show(analysis, directory, number);
      this.results.same(run, directory);
    }
  }

  /** The seconds of one pixel of the scope of the project of `directory`, when its time a division is set. */
  private screen(directory: string): { screen?: number } {
    const tab = this.store.get().tabs.find((each) => each.directory === directory);
    const per = tab?.results.board.scope?.per;
    const columns = this.columns();
    return per === undefined || columns === undefined ? {} : { screen: (per * DIVISIONS.across) / columns };
  }

  /** The run of the project of `directory`. */
  private at(directory: string): Run | undefined {
    return States.run(this.store.get(), directory);
  }

  /** Sets the run of the project of `directory`, or takes it away. */
  private put(directory: string, run: Run | undefined): void {
    this.store.set({ runs: States.put(this.store.get().runs, directory, run) });
  }

  /** Stops the run of a project, which keeps what came; so does one that another takes the place of. */
  public async stop(directory = this.store.get().active): Promise<void> {
    if (await this.tell("stop_job", directory)) {
      await this.results.refresh(directory);
    }
  }

  /** Holds the transient that goes. */
  public async pause(): Promise<void> {
    await this.tell("pause_job");
  }

  /** Lets the held transient go on. */
  public async resume(): Promise<void> {
    await this.tell("continue_job");
  }

  /** Holds the transient under way to `pace` simulated seconds a second, or lets it go as fast as it can. */
  public async pace(pace: number | undefined): Promise<void> {
    const run = this.at(this.store.get().active);
    if (run?.job === undefined || !States.busy(run)) {
      return;
    }
    this.put(run.directory, { ...run, pace });
    await this.backend.call("pace_job", { job: run.job, rate: pace === undefined ? "" : String(pace) });
  }

  /** Asks the live run of `directory`, while it goes, to keep `seconds` of simulated time. */
  public async keep(directory: string, seconds: number): Promise<void> {
    const run = this.at(directory);
    if (run?.live === true && run.job !== undefined && States.busy(run)) {
      await this.backend.call("keep_job", { job: run.job, seconds });
    }
  }

  /** Says `command` of the job under way. */
  private async tell(
    command: "stop_job" | "pause_job" | "continue_job",
    directory = this.store.get().active,
  ): Promise<boolean> {
    const run = this.at(directory);
    if (run?.job === undefined || !States.busy(run)) {
      return false;
    }
    await this.projects.attempt(async () => {
      await this.backend.call(command, { job: run.job });
    });
    return true;
  }

  /** Looks at the job until it ends or another takes its place. */
  private async follow(directory: string, job: number): Promise<JobStatus | undefined> {
    let status: JobStatus | undefined;
    do {
      await new Promise((resolve) => setTimeout(resolve, status === undefined ? 20 : POLL));
      if (this.at(directory)?.job !== job) {
        return undefined;
      }
      status = Answers.status(await this.backend.call("poll_job", { job }));
      const run = this.at(directory);
      if (run?.job !== job) {
        return undefined;
      }
      const { elapsed, share } = status;
      const held = status.state === "paused" && run.status?.state === "paused";
      const since = run.since ?? (share === undefined ? undefined : { elapsed, share });
      this.put(directory, { ...run, status, since });
      // A run refused before it began has no analysis, and still marks the operating point as followed by a failure.
      // A run that holds makes nothing new: its result is read once when it stops to hold.
      if (!held && (run.analysis !== undefined || status.state === "failed")) {
        await this.results.refresh(directory);
      }
    } while (States.live(status.state));
    const design = this.store.get().tabs.find((tab) => tab.directory === directory)?.design;
    if (status.state === "failed" && design !== undefined) {
      this.store.update({ found: { design, issues: status.issues } }, directory);
    }
    return status;
  }
}
