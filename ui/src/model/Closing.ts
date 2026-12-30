/** Closing results, with the time to take it back, and naming them. */

import type { Backend } from "./Backend";
import type { Projects } from "./Projects";
import type { ResultSummary } from "./ResultAnswers";
import { ResultRow } from "./ResultRow";
import { Results } from "./Results";
import type { Runner } from "./Runner";
import { States } from "./State";
import type { Store } from "./Store";
import { Count } from "./Count";

/** The milliseconds a closing can be taken back. */
const UNDONE_WITHIN = 10_000;

/** The closing and naming of results. */
export class Closing {
  private readonly store: Store;
  private readonly backend: Backend;
  private readonly projects: Projects;
  private readonly results: Results;
  private readonly runner: Runner;
  /** The end of the time to take the last closing of each project back. */
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();

  /** Over the results of the projects of `store`. */
  public constructor(store: Store, backend: Backend, projects: Projects, results: Results, runner: Runner) {
    this.store = store;
    this.backend = backend;
    this.projects = projects;
    this.results = results;
    this.runner = runner;
  }

  /** Closes the results of `runs` of the project in view; the run that makes one of them is stopped first. */
  public async close(runs: readonly string[]): Promise<void> {
    const state = this.store.get();
    const directory = state.active;
    const tab = States.active(state);
    const closing = tab?.results.list.filter((each) => runs.includes(each.run)) ?? [];
    const [first] = closing;
    if (tab === undefined || first === undefined) {
      return;
    }
    const front = Results.shown(tab)?.run;
    const next = ResultRow.neighbour(tab.results.list, runs, front);
    const run = States.run(state);
    if (run?.live !== true && States.busy(run) && closing.some((each) => each.state === "running")) {
      await this.runner.stop(directory);
    }
    await this.projects.attempt(async () => {
      await this.backend.call("close_results", { directory, runs });
      await this.results.refresh(directory);
      if (next !== undefined) {
        this.results.show(next.analysis, directory, next.number);
      }
      const said = closing.length === 1 ? ResultRow.title(first) : Count.of(closing.length, "result");
      this.results.closed(`Closed ${said}`, directory);
      this.arm(directory);
    });
  }

  /** Brings back what was closed last. */
  public async undo(): Promise<void> {
    const directory = this.store.get().active;
    this.disarm(directory);
    await this.projects.attempt(async () => {
      await this.backend.call("restore_results", { directory });
      this.results.closed(undefined, directory);
      await this.results.refresh(directory);
    });
  }

  /** Names the result `summary`; no name gives it its own back. */
  public async rename(summary: ResultSummary, name: string): Promise<void> {
    const directory = this.store.get().active;
    const { analysis, run } = summary;
    await this.projects.attempt(async () => {
      await this.backend.call("rename_result", { directory, analysis, run, name });
      await this.results.refresh(directory);
    });
  }

  /** Lets go of what was closed once its time is over. */
  private arm(directory: string): void {
    this.disarm(directory);
    const over = () => {
      this.results.closed(undefined, directory);
      this.results.forget(directory);
      void this.projects.attempt(async () => {
        await this.backend.call("drop_closed", { directory });
      });
    };
    this.timers.set(directory, setTimeout(over, UNDONE_WITHIN));
  }

  /** Forgets the end of the time of the project of `directory`. */
  private disarm(directory: string): void {
    clearTimeout(this.timers.get(directory));
    this.timers.delete(directory);
  }
}
