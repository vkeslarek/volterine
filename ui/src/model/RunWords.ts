/** What the head of the results says of the analyses, the run and the results. */

import { Quantity } from "./Quantity";
import type { ResultAnalysis, ResultSummary } from "./ResultAnswers";
import type { Run } from "./State";
import { States } from "./State";
import { Count } from "./Count";

/** The name of each analysis. */
export const ANALYSIS_TITLES: Readonly<Record<ResultAnalysis, string>> = {
  op: "Operating point",
  dc: "DC sweep",
  ac: "AC",
  transient: "Transient",
  noise: "Noise",
  sp: "S parameters",
  pz: "Poles and zeros",
  tf: "Transfer function",
  sens: "Sensitivity",
  pss: "Periodic steady state",
};

/** What the analyses the page fills itself give; those of the catalog bring their own. */
export const ANALYSIS_ABOUT: Readonly<Partial<Record<ResultAnalysis, string>>> = {
  op: "The DC voltages and currents, every source at its value at t = 0.",
  dc: "The DC values while one source is stepped.",
  ac: "The small-signal response over frequency.",
  transient: "The circuit over time.",
};

/** Sentences about runs and results. */
export class RunWords {
  /** How a run goes, in one line. */
  public static state(run: Run): string {
    const { status } = run;
    if (status === undefined) {
      return "starting…";
    }
    const seconds = `${status.elapsed.toFixed(1)} s`;
    switch (status.state) {
      case "running":
        return RunWords.compiling(run)
          ? `Compiling these parts, the first time only… ${seconds}`
          : `${status.stage || "starting"}… ${seconds}`;
      case "paused":
        return `paused at ${Quantity.written(status.pausedAt ?? 0, "s")}`;
      case "done":
        return `${run.checking ? "Checked, no problems" : "Done"} in ${seconds}`;
      case "failed":
        return "Failed";
      case "cancelled": {
        // A run stopped once it goes keeps what came; one ended before has nothing to keep.
        const ended = status.stage === "running" ? "Stopped" : "Cancelled";
        return run.left === undefined
          ? ended
          : `${ended}; not run: ${run.left.map((analysis) => ANALYSIS_TITLES[analysis]).join(", ")}`;
      }
    }
  }

  /**
   * How far a run has got, as a share and the time left at the pace since the first share it told; nothing while it
   * has no share.
   */
  public static progress(run: Run): string | undefined {
    const { status, since } = run;
    if (status?.share === undefined) {
      return undefined;
    }
    const done = `${String(Math.floor(status.share * 100))} %`;
    const gained = status.share - (since?.share ?? status.share);
    if (since === undefined || gained <= 0) {
      return done;
    }
    const left = ((status.elapsed - since.elapsed) * (1 - status.share)) / gained;
    const said = left < 90 ? `${String(Math.ceil(left))} s` : `${String(Math.ceil(left / 60))} min`;
    return `${done}, ${said} left`;
  }

  /** What the strip of a run under way offers: to hold a transient that goes, to let it go on, and to end it. */
  public static offers(run: Run): readonly ("pause" | "continue" | "stop" | "cancel")[] {
    const { status, analysis } = run;
    if (status?.state === "paused") {
      return ["continue", "stop"];
    }
    if (status?.stage !== "running") {
      return ["cancel"];
    }
    return analysis === "transient" ? ["pause", "stop"] : ["stop"];
  }

  /** The clock of the simulated time of a run in time: where it is, and from where a run with no stop still keeps it. */
  public static clock(summary: Pick<ResultSummary, "reach" | "keptFrom">, pausedAt?: number): string | undefined {
    const at = pausedAt ?? summary.reach?.[1];
    if (at === undefined) {
      return undefined;
    }
    const kept = summary.keptFrom === undefined ? "" : `, kept from ${Quantity.written(summary.keptFrom, "s")}`;
    return `t = ${Quantity.written(at, "s")}${kept}`;
  }

  /** Whether `run`, when there is one, is quiet. */
  public static quietly(run: Run | undefined): boolean {
    return run !== undefined && RunWords.quiet(run);
  }

  /** Whether `run` is one under way that compiles its parts. */
  public static compilingNow(run: Run | undefined): boolean {
    return run !== undefined && States.busy(run) && RunWords.compiling(run);
  }

  /** The paces offered, in simulated seconds a second: 1, 2, 5 from a microsecond to a second. */
  public static readonly PACES: readonly number[] = [-6, -5, -4, -3, -2, -1]
    .flatMap((ten) => [1, 2, 5].map((each) => Number(`${String(each)}e${String(ten)}`)))
    .concat(1);

  /** A pace as it is said. */
  public static paceOf(pace: number): string {
    return `${Quantity.written(pace, "s", 3)}/s`;
  }

  /** The pace reached, and that it is all the machine does when it is well under the one asked. */
  public static reached(reached: number, asked: number | undefined): string {
    const said = RunWords.paceOf(reached);
    return asked !== undefined && reached < 0.9 * asked
      ? `as fast as it can: ${said} of ${RunWords.paceOf(asked)} asked`
      : said;
  }

  /** Whether the parts of a run are being compiled now. */
  public static compiling(run: Run): boolean {
    return run.status?.stage === "preparing" || run.status?.stage.startsWith("compiling") === true;
  }

  /**
   * Whether a run ended with nothing more to say than how: its state goes into the head of the area. A cancelled run
   * is such: its result says where it stopped. Not one with analyses left to run.
   */
  public static quiet(run: Run): boolean {
    const state = run.status?.state;
    return (
      !run.checking &&
      run.left === undefined &&
      (state === "done" || state === "cancelled") &&
      run.status?.issues.length === 0
    );
  }

  /** What a result holds, in one line: how far it goes, its points and its time. */
  public static about(summary: ResultSummary, timed: boolean): string {
    // A result that is gone has nothing to count: the notice beside says why.
    if (summary.gone !== undefined) {
      return "";
    }
    if (summary.analysis === "op") {
      return `${String(summary.readings.length)} values`;
    }
    if (summary.table !== undefined && summary.signals.length === 0) {
      return Count.of(summary.table.rows.length, "row");
    }
    const [, to] = summary.reach ?? [0, 0];
    const reach = Quantity.written(to, summary.scale?.unit ?? "");
    const points = Count.of(summary.rows, "point");
    const took = timed && summary.elapsed > 0 ? `, ${summary.elapsed.toFixed(1)} s` : "";
    return `${reach}, ${points}${took}`;
  }

  /** Why a result that did not end well is as it is; nothing for one that did. */
  public static ending(summary: ResultSummary): string | undefined {
    const [, to] = summary.reach ?? [0, 0];
    const at = Quantity.written(to, summary.scale?.unit ?? "");
    switch (summary.state) {
      case "stopped":
        return `Stopped at ${at}: what came is kept.`;
      case "disk":
        return `Stopped at ${at}: less than 2 GB would be left on the disk.`;
      case "failed":
        if (summary.rows === 0) {
          return "The analysis failed before its first row: nothing came of it.";
        }
        return `The analysis failed at ${at}: what came is kept.`;
      case "running":
      case "done":
      case undefined:
        return undefined;
    }
  }
}
