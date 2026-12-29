/** Asking the core to compute over a result: curves of expressions, measurements and the functions there are. */

import type { Backend } from "./Backend";
import { Computed, type Answered, type FunctionEntry } from "./Computed";
import type { Design } from "./Design";
import type { ResultSummary } from "./ResultAnswers";

/** What a text is asked over. */
export interface Target {
  readonly directory: string;
  readonly summary: ResultSummary;
  readonly design: Design;
}

/** The requests of computations. */
export class Computing {
  /** The most measurements held: a view that is dragged asks each at every place. */
  private static readonly MOST = 200;
  /** The core. */
  private readonly backend: Backend;
  /** The functions, asked once. */
  private listed: Promise<FunctionEntry[]> | undefined;
  /** The measurements asked, by what was asked: a formula shown in two places is asked once. */
  private readonly asked = new Map<string, Promise<Answered>>();

  /** Requests over `backend`. */
  public constructor(backend: Backend) {
    this.backend = backend;
  }

  /** The functions there are. */
  public functions(): Promise<FunctionEntry[]> {
    this.listed ??= this.backend.call("functions", {}).then((json) => Computed.functions(json));
    return this.listed;
  }

  /** The curve of `text`. */
  public async curve(target: Target, text: string): Promise<Answered> {
    return Computed.answered(await this.backend.call("expression", Computing.asked(target, text)));
  }

  /** The number of `text` over `range`; over the whole run without one. */
  public async measure(target: Target, text: string, range?: readonly [number, number]): Promise<Answered> {
    const asked = Computing.asked(target, text);
    const ranged = range === undefined ? asked : { ...asked, from: range[0], to: range[1] };
    const key = JSON.stringify(ranged);
    const held = this.asked.get(key);
    if (held !== undefined) {
      return held;
    }
    const answer = this.backend.call("measurement", ranged).then((json) => Computed.answered(json));
    this.asked.set(key, answer);
    const [oldest] = this.asked.keys();
    if (this.asked.size > Computing.MOST && oldest !== undefined) {
      this.asked.delete(oldest);
    }
    // One that was refused may be asked again: the refusal is kept where the requests are.
    answer.catch(() => this.asked.delete(key));
    return answer;
  }

  /** The arguments every request has. */
  private static asked({ directory, summary, design }: Target, text: string) {
    return { directory, analysis: summary.analysis, run: summary.run, design, text };
  }
}
