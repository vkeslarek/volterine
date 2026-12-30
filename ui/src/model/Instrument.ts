/**
 * The scope of a live run: what it is set to, which is kept with the project, what it holds, and its channels, the
 * probes of the drawing by themselves and whatever the person adds with a click.
 */

import { Connectivity } from "./Connectivity";
import { Curves, type CurveName } from "./Curve";
import type { ResultSummary, Signal } from "./ResultAnswers";
import { CHANNELS, Scope, type Screen, type ScopeSettings } from "./Scope";
import type { ResultsView } from "./State";
import type { Store } from "./Store";
import { Subjects } from "./Subjects";

/** One channel of the scope. */
export interface Channel {
  readonly key: string;
  readonly name: string;
  readonly signal: Signal;
  /** Whether it is a lane of levels under the screen. */
  readonly digital: boolean;
  /** The number of its colour. */
  readonly colour: number;
}

/** The scope of the tab in view. */
export class Instrument {
  /** Where the state is. */
  private readonly store: Store;

  /** The scope over the state in `store`. */
  public constructor(store: Store) {
    this.store = store;
  }

  /** The channels of the run `summary` as `settings` have them: the probes, then what was added. */
  public static channels(summary: ResultSummary | undefined, settings: ScopeSettings, subjects: Subjects): Channel[] {
    const signals = summary?.signals ?? [];
    const probes = signals.filter((signal) => signal.probe !== undefined).map((signal) => Curves.of(signal));
    const added = settings.added.filter((name) => !probes.some((probe) => Curves.same(probe, name)));
    const found = [...probes, ...added].flatMap((name) => {
      const key = Curves.key(name);
      const signal = subjects.signal(name, signals);
      return signal === undefined || settings.removed.includes(key) ? [] : [{ key, name, signal }];
    });
    let analog = 0;
    return found
      .filter(({ signal }) => signal.bits !== undefined || (analog += 1) <= CHANNELS)
      .map(({ key, name, signal }, colour) => ({
        key,
        name: subjects.name(name),
        signal,
        digital: signal.bits !== undefined,
        colour,
      }));
  }

  /** Changes what the scope of the project in view is set to; it is kept with the project and is no step to undo. */
  public set(change: (old: ScopeSettings) => ScopeSettings): void {
    const board = this.store.tab()?.results.board;
    if (board !== undefined) {
      this.view({ board: { ...board, scope: change(board.scope ?? Scope.NEW), looked: true } });
    }
  }

  /** Holds the screen on `screen`, or lets it follow the run again. */
  public hold(screen: Screen | undefined): void {
    this.view({ held: screen });
  }

  /** Adds the channel of what is at the element `key` of the drawing: the voltage of a wire, the current of a part. */
  public pick(key: string): boolean {
    const sheet = this.store.sheet();
    const [kind = "", rest = ""] = key.split(":");
    if (sheet === undefined) {
      return false;
    }
    const subjects = this.subjects();
    if (kind === "wire") {
      const [x = 0, y = 0] = rest.split(",").map(Number);
      const net = subjects.net(Connectivity.of(sheet).netAt([x, y]));
      return net !== undefined && this.add(net);
    }
    const terminals = sheet.terminals().filter((terminal) => terminal.id.startsWith(`${rest}.`));
    return kind === "component" && terminals.length === 2 && this.terminals(terminals.map((each) => each.id));
  }

  /** Adds the current of the first of `terminals` that the live run records; answers whether it records one. */
  public terminals(terminals: readonly string[]): boolean {
    const subjects = this.subjects();
    const lasting = terminals.map((id) => subjects.identified(id));
    const current = this.store
      .tab()
      ?.results.live?.signals.find(
        (signal) => signal.kind === "current" && lasting.some((id) => signal.terminals.includes(id)),
      );
    const [terminal] = current?.terminals ?? [];
    if (terminal === undefined) {
      this.store.set({ notice: "This run records no current there: put a current probe on it and press Live again." });
      return false;
    }
    return this.add(subjects.terminal(terminal));
  }

  /** Takes the channel `key` off the screen. */
  public remove(key: string): void {
    this.set((old) => ({
      ...old,
      added: old.added.filter((name) => Curves.key(name) !== key),
      removed: [...old.removed.filter((each) => each !== key), key],
    }));
  }

  /** Adds the channel `name`; answers whether the live run records it. */
  private add(name: CurveName): boolean {
    const signals = this.store.tab()?.results.live?.signals ?? [];
    if (this.subjects().signal(name, signals) === undefined) {
      this.store.set({ notice: "This run does not record that net: press Live again after recording it." });
      return false;
    }
    const key = Curves.key(name);
    this.set((old) => ({
      ...old,
      added: [...old.added.filter((each) => Curves.key(each) !== key), name],
      removed: old.removed.filter((each) => each !== key),
    }));
    return true;
  }

  /** The drawing in view as curves read it. */
  private subjects(): Subjects {
    const { catalog } = this.store.get();
    return Subjects.of(this.store.tab()?.design, catalog);
  }

  /** Changes the results of the tab in view. */
  private view(changes: Partial<ResultsView>): void {
    const tab = this.store.tab();
    if (tab !== undefined) {
      this.store.update({ results: { ...tab.results, ...changes } });
    }
  }
}
