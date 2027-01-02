/** The results of the projects: asking for them, the plot of each analysis, and the drawing's way to a curve. */

import { Fronts } from "./Fronts";
import { PlotTools, type PlotTool } from "./PlotTool";
import type { Toward } from "./Stepping";
import { Traces, type Trace } from "../plot/Trace";
import type { Backend } from "./Backend";
import { Instrument } from "./Instrument";
import type { Measured } from "./Scope";
import type { Range } from "../plot/AxisScale";
import { Board, type BoardState, type Card, type PlotKind } from "./Board";
import type { Answered } from "./Computed";
import { Connectivity } from "./Connectivity";
import { Curves, type CurveName, type Curve } from "./Curve";
import { Json } from "./Json";
import type { Probe } from "./Design";
import { Subjects } from "./Subjects";
import type { Point } from "./Geometry";
import { Plot, type PlotState } from "./Plot";
import { Peaks, type Spread } from "./Peaks";
import { PlotLayout, type Frame } from "./PlotLayout";
import type { OperatingResult } from "./Operating";
import { Projects } from "./Projects";
import {
  ResultAnswers,
  type DeviceReadout,
  type OperatingData,
  type ResultAnalysis,
  type ResultSummary,
  type Signal,
} from "./ResultAnswers";
import { Scattering } from "./Scattering";
import { Sheet } from "./Sheet";
import { Statistical, type Statistics } from "./Statistics";
import { FastWords } from "./FastWords";
import { States, type Area, type ResultsView, type State, type Drawn } from "./State";
import type { Store } from "./Store";
import { Table, type TableColumn } from "./Table";
import { Turns } from "./Turns";
import type { Viewport } from "./Viewport";
import { Reach } from "./Reach";
import { Count } from "./Count";

/** The least height of the area, and of the sheet over it. */
const LEAST = 150;

/** A request for the results of a project under way, and the one to make after it. */
interface Asked {
  done: Promise<void>;
  again: Promise<void> | undefined;
}

/** The results of the open projects. */
export class Results {
  /** Where the state is. */
  private readonly store: Store;
  /** The core. */
  private readonly backend: Backend;
  /** For showing refusals. */
  private readonly projects: Projects;
  /** The requests of the results under way, by project: a later one is made when it ends. */
  private readonly asking = new Map<string, Asked>();
  /** What was refused of each request that was, so that it is not made again until what it asks changes. */
  private readonly refused = new Map<string, unknown>();
  /** Where columns of results spend their scale, as answered, so that only a new column is asked. */
  private readonly measured = new Map<string, Spread>();
  /** The statistics, counted one at a time. */
  private readonly counting = new Turns();

  /** The scope of the live run. */
  public readonly instrument: Instrument;

  /** The results over the state in `store`. */
  public constructor(store: Store, backend: Backend, projects: Projects) {
    this.store = store;
    this.backend = backend;
    this.projects = projects;
    this.instrument = new Instrument(store);
  }

  /** Whether the area shows: opened, and with something of the project in view to say, or asked for whole. */
  public static visible(state: State): boolean {
    const tab = States.active(state);
    const { open, full } = state.results;
    const running = States.run(state) !== undefined;
    return open && tab !== undefined && (full || running || Results.some(tab));
  }

  /** Whether the project of `tab` has anything to show. */
  private static some(tab: Drawn): boolean {
    return tab.results.list.length > 0 || tab.results.live !== undefined;
  }

  /** The result in view of a tab. */
  public static shown(tab: Drawn | undefined): ResultSummary | undefined {
    return tab === undefined ? undefined : Fronts.of(tab.results, tab.results.shown);
  }

  /**
   * The key of the selected element whose curve "Plot" gives and takes: the only one selected, a wire or a part of two
   * terminals, while the area shows a plot.
   */
  public static plottable(state: State): string | undefined {
    const tab = States.active(state);
    const plots = Results.visible(state) && Results.plot(tab) !== undefined && Results.shown(tab)?.analysis !== "op";
    const [key = "", other] = tab?.selection ?? [];
    const kind = key.split(":")[0];
    return plots && other === undefined && (kind === "wire" || kind === "component") ? key : undefined;
  }

  /** Puts the curve of the selected element in the plot, or takes it out. */
  public plotSelected(): void {
    const key = Results.plottable(this.store.get());
    const sheet = this.store.sheet();
    if (key !== undefined && sheet !== undefined) {
      this.plotElement(sheet, key);
    }
  }

  /**
   * The result `summary` with the signals that the expressions of `plot` gave in `answers`, and, by the key of its curve,
   * why each of the others has none.
   */
  public static derived(
    summary: ResultSummary | undefined,
    curves: readonly Curve[] | undefined,
    answers: ReadonlyMap<string, Answered> | undefined,
  ): { summary: ResultSummary | undefined; lacking: ReadonlyMap<string, string> } {
    const lacking = new Map<string, string>();
    const signals: Signal[] = [];
    for (const curve of curves ?? []) {
      if (curve.subject.kind !== "expression") {
        continue;
      }
      const answer = answers?.get(curve.subject.text);
      if (answer?.kind === "signal") {
        signals.push(answer.signal);
      } else {
        lacking.set(Curves.key(curve), Results.lacked(answer));
      }
    }
    if (summary === undefined || signals.length === 0) {
      return { summary, lacking };
    }
    return { summary: { ...summary, signals: [...summary.signals, ...signals] }, lacking };
  }

  /** The requests of measurements written as JSON: number, text and range of each. */
  public static requests(written: string): [number, string, readonly [number, number] | undefined][] {
    return new Json(JSON.parse(written)).list((each) => {
      const [id, text, range] = each.list((part) => part);
      const ends = range?.optional((pair) => pair.list((end) => end.number()));
      const [from = 0, to = 0] = ends ?? [];
      return [id?.number() ?? 0, text?.text() ?? "", ends === undefined ? undefined : [from, to]];
    });
  }

  /** Why a curve of an expression is not there. */
  private static lacked(answer: Answered | undefined): string {
    if (answer?.kind === "fault") {
      return answer.fault.message;
    }
    return answer?.kind === "reason" ? answer.reason : "computing…";
  }

  /** The plot that the signal list and the keys act on, of the result in view. */
  public static plot(tab: Drawn | undefined): Card | undefined {
    return tab === undefined ? undefined : Board.current(tab.results.board, tab.results.shown);
  }

  /** Asks what results the project of `directory` has, told against its drawing now. */
  public async refresh(directory = this.store.get().active): Promise<void> {
    const under = this.asking.get(directory);
    if (under !== undefined) {
      // What changed since it was asked is asked again, once, when it ends.
      under.again ??= under.done.then(() => this.refresh(directory));
      return under.again;
    }
    const asked: Asked = { done: Promise.resolve(), again: undefined };
    this.asking.set(directory, asked);
    asked.done = this.ask(directory).finally(() => {
      this.asking.delete(directory);
    });
    return asked.done;
  }

  /**
   * Shows the result of `analysis` in the project of `directory`: what the person chose, or what the run they started
   * gives, once.
   */
  public show(analysis: ResultAnalysis, directory = this.store.get().active, number?: number): void {
    const board = this.store.get().tabs.find((each) => each.directory === directory)?.results.board;
    const brought = board === undefined || number === undefined ? board : Board.brought(board, analysis, number);
    const moved = brought === undefined || brought === board ? {} : { board: brought };
    this.view({ shown: analysis, instrument: false, ...moved }, directory);
    // The parts of an operating point are those of the one in front.
    if (analysis === "op" && number !== undefined) {
      void this.refresh(directory);
    }
  }

  /** Says what was closed, or no more. */
  public closed(said: string | undefined, directory = this.store.get().active): void {
    this.view({ closed: said }, directory);
  }

  /** Lets go of the plots of the results that were closed for good. */
  public forget(directory: string): void {
    const results = this.store.get().tabs.find((each) => each.directory === directory)?.results;
    if (results !== undefined) {
      const held = results.list.map((each) => Board.keyOf(each.analysis, each.number ?? 1));
      this.view({ board: Board.cleared(results.board, new Set(held)) }, directory);
    }
  }

  /** Marks the result of `run` as the one a run would make again, or none. */
  public same(run: string | undefined, directory = this.store.get().active): void {
    this.view({ same: run }, directory);
  }

  /** Shows the scope of the live run of the project of `directory`, following the run. */
  public watch(directory = this.store.get().active): void {
    this.view({ instrument: true, held: undefined }, directory);
  }

  /** Takes `tool` in hand over the plots of the result in view. */
  public hold(tool: PlotTool): void {
    const tab = this.store.tab();
    const shown = tab?.results.shown;
    if (tab !== undefined && shown !== undefined) {
      this.view({ tools: { ...tab.results.tools, [shown]: tool } });
    }
  }

  /** Puts down the tool in hand over the plots, for the one a result starts with; answers whether there was another. */
  public release(): boolean {
    const { tools, shown } = this.store.tab()?.results ?? {};
    const held = shown === undefined ? undefined : tools?.[shown];
    if (held === undefined || held === PlotTools.START) {
      return false;
    }
    this.hold(PlotTools.START);
    return true;
  }

  /** Brings every plot of the transient to forty details of `step` seconds around the instant `at`, and marks it. */
  public around(at: number, step: number): void {
    const x = { from: at - 20 * step, to: at + 20 * step };
    this.arrange((board) =>
      Board.throughout(board, (card) => {
        const [curve] = card.curves;
        if (card.analysis !== "transient" || curve === undefined) {
          return card;
        }
        const shown = { ...card, x };
        const marked = card.markers.some((marker) => marker.at === at);
        return marked ? shown : { ...shown, ...Plot.marked(shown, { at, curve }) };
      }),
    );
  }

  /** Changes what the plot `id` shows, as the person asked; without `id`, the plot in view. */
  public change(change: (plot: PlotState) => PlotState, id = Results.plot(this.store.tab())?.id): void {
    if (id !== undefined) {
      this.arrange((board) => Board.changed(board, id, (card) => Results.kept(card, change(card))));
    }
  }

  /** Makes anew the names of the probes in every plot, for one renamed on the drawing and later taken out. */
  private static named(board: BoardState, subjects: Subjects): BoardState {
    return Board.throughout(board, (card) => Results.kept(card, Plot.named(card, subjects)));
  }

  /** Changes what the plot `id` shows as its data asks: nothing the person has to save. */
  public settle(change: (plot: PlotState) => PlotState, id: number): void {
    this.arrange((board) => Board.settled(board, id, (card) => Results.kept(card, change(card))));
  }

  /** Does `arranged` to the board of the project in view. */
  public arrange(arranged: (board: BoardState) => BoardState): void {
    const board = this.store.tab()?.results.board;
    const next = board && arranged(board);
    if (next !== undefined && next !== board) {
      this.view({ board: next });
    }
  }

  /** Tells why the board in view cannot do what was asked, where `why` says a reason. */
  public refuse(why: (board: BoardState) => string | undefined): void {
    const board = this.store.tab()?.results.board;
    const reason = board && why(board);
    if (reason !== undefined) {
      this.tell(reason);
    }
  }

  /** Makes `card` the plot that is acted on, and its analysis the one in view. */
  public select(card: Card): void {
    const tab = this.store.tab();
    if (tab !== undefined && (tab.results.board.selected !== card.id || tab.results.shown !== card.analysis)) {
      this.view({ shown: card.analysis, board: { ...tab.results.board, selected: card.id } });
    }
  }

  /** Adds a plot of `kind` of the result in view. */
  public add(kind: PlotKind): void {
    const summary = Results.shown(this.store.tab());
    if (summary !== undefined) {
      const plot = this.starting(summary, new Subjects(this.store.sheet()));
      const curves = kind === "reflection" ? [] : plot.curves;
      this.arrange((board) => Board.added(board, summary.analysis, kind, { ...plot, curves }));
    }
  }

  /** Waits for the plot of a run of `analysis` just started in the project of `directory`. */
  public expect(analysis: ResultAnalysis, directory: string): void {
    const board = this.store.get().tabs.find((each) => each.directory === directory)?.results.board;
    if (board !== undefined) {
      this.view({ board: { ...board, expected: [...board.expected, analysis] } }, directory);
    }
  }

  /** Opens, closes or widens the area. */
  public area(changes: Partial<Area>): void {
    this.store.set({ results: { ...this.store.get().results, ...changes } });
  }

  /** Gives the area the whole window, or gives it back; a closed area opens so. */
  public toggleFull(): void {
    const { open, full } = this.store.get().results;
    this.area({ open: true, full: !open || !full });
  }

  /** Closes the area, or opens it again. */
  public toggleOpen(): void {
    const { open } = this.store.get().results;
    this.area({ open: !open, full: false });
  }

  /** Drags the divider to `height` pixels for the area, in a window whose sheet and area have `room` together. */
  public resize(height: number, room: number): void {
    this.area({ height: Math.round(Math.max(LEAST, Math.min(room - LEAST, height))) });
  }

  /**
   * Gives probes just placed their curves: a curve that reads the same is renamed to the probe in every plot, and the
   * plot of curves in view of each analysis takes it, shown or not.
   */
  public probed(probes: readonly Probe[]): void {
    const tab = this.store.tab();
    const subjects = new Subjects(this.store.sheet());
    if (tab === undefined) {
      return;
    }
    const { board } = tab.results;
    const cards = board.cards.map((card) => {
      const current = card.kind === "curves" && Board.current(board, card.analysis)?.id === card.id;
      return probes.reduce((left, probe) => {
        const name = Subjects.probe(probe);
        return Results.kept(left, current ? Plot.probed(left, name, subjects) : Plot.renamedBy(left, name, subjects));
      }, card);
    });
    this.view({ board: Board.stepped(board, cards) });
  }

  /**
   * Puts the curve of what is at a point of the plane in the plot, or takes it out: a current of a terminal or a part
   * with two terminals, else the voltage of a net. Answers whether there was something there.
   */
  public plotAt(viewport: Viewport, world: Point): boolean {
    const sheet = this.store.sheet();
    if (sheet === undefined || !this.store.get().results.open) {
      return false;
    }
    const terminal = sheet.terminalNear(world, Reach.connector(viewport));
    if (this.store.tab()?.results.instrument === true) {
      const hit = sheet.elementAt(world, Reach.wire(viewport));
      return terminal === undefined
        ? hit !== undefined && this.instrument.pick(hit)
        : this.instrument.terminals([terminal.id]);
    }
    if (terminal !== undefined) {
      this.plotTerminals([terminal.id], `the terminal ${terminal.id}`);
      return true;
    }
    const hit = sheet.elementAt(world, Reach.wire(viewport));
    if (hit === undefined) {
      return false;
    }
    return this.plotElement(sheet, hit);
  }

  /** As [`Results.plotAt`], for a selected element by its key: a wire or a part. */
  public plotElement(sheet: Sheet, key: string): boolean {
    const [kind = "", rest = ""] = key.split(":");
    if (kind === "wire") {
      const name = Results.netOfWire(sheet, key);
      if (name !== undefined) {
        this.switch(name);
      }
      return name !== undefined;
    }
    if (kind === "component") {
      const terminals = sheet.terminals().filter((terminal) => terminal.id.startsWith(`${rest}.`));
      if (terminals.length !== 2) {
        this.tell(`${rest}: a current is shown of a part with two terminals, or of a terminal that has a probe.`);
        return true;
      }
      this.plotTerminals(
        terminals.map((terminal) => terminal.id),
        rest,
      );
      return true;
    }
    return false;
  }

  /** Puts the curve `name` in the plot, or takes it out; where there is no plot, one is made for it. */
  public toggle(name: CurveName): void {
    const summary = Results.shown(this.store.tab());
    if (Results.plot(this.store.tab()) === undefined && summary !== undefined) {
      this.arrange((board) => Board.added(board, summary.analysis, "curves", Plot.of([])));
    }
    this.change((plot) => Plot.toggled(plot, name));
  }

  /** As [`Results.toggle`] from the drawing, where every curve of the quantity pressed goes. */
  private switch(name: CurveName): void {
    const subjects = new Subjects(this.store.sheet());
    this.change((plot) => Plot.switched(plot, name, subjects));
  }

  /** The traces of `columns` of the result `summary` over `frames`, from `from` to `to` in `pixels` columns. */
  public async window(
    directory: string,
    summary: ResultSummary,
    frames: readonly Frame[],
    span: { from: number; to: number; logarithmic: boolean },
    pixels: number,
  ): Promise<Map<number, Trace>> {
    const columns = PlotLayout.columns(frames);
    if (columns.length === 0 || summary.rows === 0) {
      return new Map();
    }
    const asked = {
      directory,
      analysis: summary.analysis,
      run: summary.run,
      columns,
      from: span.from,
      to: span.to,
      pixels,
      logarithmic: span.logarithmic,
    };
    const numbers = await this.read(directory, summary, ["window", asked], () => this.backend.bytes("window", asked));
    if (numbers === undefined) {
      return new Map();
    }
    const traces = Traces.read(numbers, columns.length, span);
    return new Map(columns.map((column, place) => [column, traces[place] ?? Results.nothing()]));
  }

  /** Where the `columns` of the result `summary` spend the scale: see [`Peaks.read`]. */
  public async spreads(
    directory: string,
    summary: ResultSummary,
    columns: readonly number[],
    logarithmic: boolean,
    plot: number,
  ): Promise<Map<number, Spread>> {
    if (columns.length === 0 || summary.rows === 0) {
      return new Map();
    }
    const key = (column: number) => JSON.stringify([directory, summary.run, summary.analysis, logarithmic, column]);
    const asked = columns.filter((column) => !this.measured.has(key(column)));
    if (asked.length > 0) {
      const request = { directory, analysis: summary.analysis, run: summary.run, columns: asked, logarithmic, plot };
      const numbers = await this.read(directory, summary, ["spread", request], () =>
        this.backend.bytes("spread", request),
      );
      if (numbers === undefined) {
        return new Map();
      }
      for (const [column, spread] of Peaks.read(numbers, asked)) {
        this.measured.set(key(column), spread);
      }
    }
    return new Map(
      columns.flatMap((column) => {
        const spread = this.measured.get(key(column));
        return spread === undefined ? [] : [[column, spread]];
      }),
    );
  }

  /**
   * The histogram or scatter of `asked` of the result `summary`, for the plot `plot`; none when a later request of the
   * plot took its place before its turn.
   */
  public async statistics(
    directory: string,
    summary: ResultSummary,
    asked: { columns: readonly number[]; bins: number; from: number | undefined; to: number | undefined },
    plot: number,
  ): Promise<Statistics | undefined> {
    const { columns, bins, from, to } = asked;
    const range = from === undefined || to === undefined ? {} : { from, to };
    const request = { directory, analysis: summary.analysis, run: summary.run, columns, bins, ...range };
    const ask = async () => Statistical.read(await this.backend.call("statistics", request));
    return this.counting.take(plot, () => this.read(directory, summary, ["statistics", request], ask));
  }

  /** The traces of the columns of a scope's screen, in `pixels` columns of pixels. */
  public async traces(
    directory: string,
    summary: ResultSummary,
    columns: readonly number[],
    span: Range,
    pixels: number,
  ): Promise<Trace[]> {
    const linear = { from: span.from, to: span.to, logarithmic: false };
    const asked = { directory, analysis: summary.analysis, run: summary.run, columns, ...linear, pixels };
    return Traces.read(await this.backend.bytes("window", asked), columns.length, linear);
  }

  /** The least and the greatest of each of `columns` in the rows the result keeps now; none for one with no number. */
  public async reach(
    directory: string,
    summary: ResultSummary,
    columns: readonly number[],
  ): Promise<(readonly [number, number] | undefined)[]> {
    const request = { directory, analysis: summary.analysis, run: summary.run, columns };
    const numbers = await this.backend.bytes("reach", request);
    return columns.map((_, place) => {
      const [least = NaN, greatest = NaN] = numbers.subarray(2 * place, 2 * place + 2);
      return Number.isNaN(least) ? undefined : [least, greatest];
    });
  }

  /** The last instant of the crossing `asked` for; none when there is none. */
  public async trigger(
    directory: string,
    summary: ResultSummary,
    asked: { column: number; level: number; slope: string; before: number; since: number },
  ): Promise<number | undefined> {
    const request = { directory, analysis: summary.analysis, run: summary.run, ...asked };
    const answer = await this.backend.call("scope_trigger", request);
    return answer.isEmpty() ? undefined : answer.number();
  }

  /** What the last rows of `columns` hold, the first being the trigger's. */
  public async auto(
    directory: string,
    summary: ResultSummary,
    columns: readonly number[],
    since: number,
  ): Promise<Measured> {
    const request = { directory, analysis: summary.analysis, run: summary.run, columns, since };
    const answer = await this.backend.call("scope_auto", request);
    const span = (each: Json): [number, number] => {
      const [least = 0, greatest = 0] = each.list((end) => end.number());
      return [least, greatest];
    };
    return {
      spans: answer.field("spans").list((each) => (each.isEmpty() ? undefined : span(each))),
      period: answer.field("period").optional((period) => period.number()),
      settled: answer.field("settled").boolean(),
    };
  }

  /** The values of `columns` at `at`. */
  public async values(
    directory: string,
    summary: ResultSummary,
    columns: readonly number[],
    at: number,
  ): Promise<number[]> {
    if (columns.length === 0) {
      return [];
    }
    const logarithmic = summary.scale?.logarithmic ?? false;
    const request = { directory, analysis: summary.analysis, run: summary.run, columns, from: at, logarithmic };
    const ask = async () => ResultAnswers.values(await this.backend.call("values", request));
    return (await this.read(directory, summary, ["values", request], ask)) ?? [];
  }

  /** The instant of the change of a level asked for from `at`; none when there is no such change. */
  public async edge(
    directory: string,
    summary: ResultSummary,
    asked: { readonly column: number; readonly at: number; readonly toward: Toward; readonly within?: number },
  ): Promise<number | undefined> {
    const request = { directory, analysis: summary.analysis, run: summary.run, ...asked };
    const ask = async () => (await this.backend.call("edge", request)).optional((place) => place.number());
    return this.read(directory, summary, ["edge", request], ask);
  }

  /** What each of `columns` passed through at the instant `at`. */
  public async instant(
    directory: string,
    summary: ResultSummary,
    columns: readonly number[],
    at: number,
  ): Promise<number[][]> {
    if (columns.length === 0) {
      return [];
    }
    const request = { directory, analysis: summary.analysis, run: summary.run, columns, at };
    const ask = async () =>
      (await this.backend.call("instant", request)).list((column) => column.list((value) => value.number()));
    return (await this.read(directory, summary, ["instant", request], ask)) ?? [];
  }

  /** The rows from `first` of `columns`: the scale, then each column. */
  public async rows(
    directory: string,
    summary: ResultSummary,
    columns: readonly number[],
    first: number,
    count: number,
  ): Promise<Float64Array[]> {
    const request = { directory, analysis: summary.analysis, run: summary.run, columns, first, count };
    const numbers = await this.read(directory, summary, ["table", request], () => this.backend.bytes("table", request));
    if (numbers === undefined) {
      return [];
    }
    const rows = numbers[0] ?? 0;
    return Array.from({ length: columns.length + 1 }, (_, column) =>
      numbers.subarray(1 + column * rows, 1 + (column + 1) * rows),
    );
  }

  /** The rows chosen after a press on `row`; with `extending`, up to it from where the choice began. */
  public choose(
    chosen: readonly [number, number] | undefined,
    row: number,
    extending: boolean,
  ): readonly [number, number] {
    return extending && chosen !== undefined ? [chosen[0], row] : [row, row];
  }

  /** Whether `row` is among those chosen. */
  public isChosen(chosen: readonly [number, number] | undefined, row: number): boolean {
    return chosen !== undefined && row >= Math.min(...chosen) && row <= Math.max(...chosen);
  }

  /** Puts the chosen rows on the clipboard, at full precision. */
  public async copyRows(
    summary: ResultSummary,
    columns: readonly TableColumn[],
    chosen: readonly [number, number],
  ): Promise<void> {
    const first = Math.min(...chosen);
    const count = Math.max(...chosen) - first + 1;
    await this.projects.attempt(async () => {
      const asked = columns.map((column) => column.column);
      const rows = await this.rows(this.store.get().active, summary, asked, first, count);
      const scale = `${summary.scale?.name ?? "x"} (${summary.scale?.unit ?? ""})`;
      await navigator.clipboard.writeText(Table.copied(FastWords.scale(scale, summary.fast), columns, rows));
      const copied = rows[0]?.length ?? 0;
      this.tell(
        copied < count
          ? `Copied the first ${String(copied)} of ${Count.of(count, "row")}.`
          : `Copied ${Count.of(copied, "row")}.`,
      );
    });
  }

  /**
   * What `ask` answers about the result `summary`. A refusal asks for the results again: when the result has been
   * replaced or cannot be read, the area says that itself and there is no answer. What was refused is not asked again
   * until `request`, all that the answer depends on, differs: the same refusal is told.
   */
  public async read<Answer>(
    directory: string,
    summary: ResultSummary,
    request: unknown,
    ask: () => Promise<Answer>,
  ): Promise<Answer | undefined> {
    const key = JSON.stringify([summary.run, request]);
    if (this.refused.has(key)) {
      throw this.refused.get(key);
    }
    try {
      return await ask();
    } catch (error) {
      this.refused.set(key, error);
      await this.refresh(directory);
      const tab = this.store.get().tabs.find((each) => each.directory === directory);
      const now = tab === undefined ? undefined : Fronts.of(tab.results, summary.analysis);
      if (now?.run !== summary.run || now.gone !== undefined) {
        return undefined;
      }
      throw error;
    }
  }

  /** A trace with nothing in it. */
  private static nothing(): Trace {
    return { kind: "samples", x: new Float64Array(), y: new Float64Array() };
  }

  /** The choice of the net of a selected wire. */
  private static netOfWire(sheet: Sheet, key: string): CurveName | undefined {
    const [, numbers = ""] = key.split(":");
    const [x = 0, y = 0] = numbers.split(",").map(Number);
    return new Subjects(sheet).net(Connectivity.of(sheet).netAt([x, y]));
  }

  /** The current of the first of `terminals` that the result in view recorded, in or out of the plot. */
  private plotTerminals(terminals: readonly string[], what: string): void {
    const subjects = new Subjects(this.store.sheet());
    const lasting = terminals.map((id) => subjects.identified(id));
    const signals = Results.shown(this.store.tab())?.signals ?? [];
    const current = signals.find(
      (signal) => signal.kind === "current" && lasting.some((id) => signal.terminals.includes(id)),
    );
    const [terminal] = current?.terminals ?? [];
    if (terminal === undefined) {
      this.tell(`No current of ${what} was recorded: put a current probe on it and run again.`);
    } else {
      this.switch(subjects.terminal(terminal));
    }
  }

  /** Shows a sentence in the status line. */
  private tell(notice: string): void {
    this.store.set({ notice });
  }

  /** Changes the results of the tab in view. */
  private view(changes: Partial<ResultsView>, directory = this.store.get().active): void {
    const tab = this.store.get().tabs.find((each) => each.directory === directory);
    if (tab !== undefined) {
      this.store.update({ results: { ...tab.results, ...changes } }, directory);
    }
  }

  /** One request for the results of a project. */
  private async ask(directory: string): Promise<void> {
    const tab = this.store.get().tabs.find((each) => each.directory === directory);
    if (tab === undefined) {
      return;
    }
    await this.projects.attempt(async () => {
      const answer = await this.backend.call("results", { directory, design: tab.design });
      const list = ResultAnswers.list(answer);
      const live = ResultAnswers.live(answer);
      // A live run found failed when the project is opened, and newer than every result, is what is shown.
      const told = tab.results.live === undefined && Results.failedLast(live, list);
      this.take(directory, list, tab.results.operating, told);
      this.view(told ? { live, instrument: true } : { live }, directory);
      const results = this.store.get().tabs.find((each) => each.directory === directory)?.results;
      if (results !== undefined) {
        const front = Fronts.of(results, "op");
        this.view({ operating: await this.operating(directory, front, results.operating) }, directory);
      }
    });
  }

  /** The parts of the operating point of `list`, read once for each run. */
  private async operating(
    directory: string,
    summary: ResultSummary | undefined,
    held: OperatingData | undefined,
  ): Promise<OperatingData | undefined> {
    if (summary?.state !== "done" || summary.gone !== undefined || summary.superseded) {
      return undefined;
    }
    const { run } = summary;
    if (held?.run === run) {
      return held;
    }
    try {
      const answer = await this.backend.call("operating_point", { directory, run });
      return { run, parts: ResultAnswers.operating(answer) };
    } catch (error) {
      return { run, gone: Projects.said(error) };
    }
  }

  /** What the operating point says of the part of identity `part`, in the project in view. */
  public async device(part: string): Promise<DeviceReadout | undefined> {
    const directory = this.store.get().active;
    const tab = this.store.tab();
    const summary = tab === undefined ? undefined : Fronts.of(tab.results, "op");
    if (summary?.state !== "done" || summary.superseded || summary.gone !== undefined) {
      return undefined;
    }
    const ask = async () =>
      ResultAnswers.device(await this.backend.call("device_values", { directory, run: summary.run, part }));
    return this.read(directory, summary, ["device_values", part], ask);
  }

  /** Stops the reading of the models' values of the project in view. */
  public async stopValues(): Promise<void> {
    await this.reading("stop_values");
  }

  /** Lets the models' values of the operating point in view be read again, after a failure or a stop. */
  public async readValuesAgain(): Promise<void> {
    await this.reading("read_values_again");
  }

  /** Says `command` of the reading of the models' values of the operating point in view. */
  private async reading(command: "stop_values" | "read_values_again"): Promise<void> {
    const directory = this.store.get().active;
    const tab = this.store.tab();
    const summary = tab === undefined ? undefined : Fronts.of(tab.results, "op");
    if (summary !== undefined) {
      await this.projects.attempt(async () => {
        await this.backend.call(command, { directory, run: summary.run });
      });
    }
  }

  /** Whether the live run failed and no result is newer. */
  public static failedLast(live: ResultSummary | undefined, list: readonly ResultSummary[]): boolean {
    return live?.state === "failed" && list.every((each) => (each.time ?? 0) <= (live.time ?? 0));
  }

  /** The operating point of a tab, as its values are read from it. */
  public static operatingOf(results: ResultsView | undefined): OperatingResult {
    const summary = results === undefined ? undefined : Fronts.of(results, "op");
    const live = results?.instrument === true ? results.live : undefined;
    const moment = live?.gone === undefined ? live : undefined;
    return { summary, data: results?.operating, ended: moment ?? Results.ended(results), moment };
  }

  /**
   * The run in time or sweep whose ends the meters read: the one in view when it has them, else the last run of those in
   * front that is done, or goes or was stopped in time. A run is named by the time it began.
   */
  private static ended(results: ResultsView | undefined): ResultSummary | undefined {
    const fronts = (["transient", "dc"] as const).flatMap((analysis) => {
      const front = results === undefined ? undefined : Fronts.of(results, analysis);
      return front === undefined ? [] : [front];
    });
    const done = fronts.filter(
      (each) =>
        (each.analysis === "transient" || each.analysis === "dc") &&
        (each.state === "done" ||
          (each.analysis === "transient" && (each.state === "running" || each.state === "stopped"))) &&
        each.gone === undefined &&
        !each.superseded,
    );
    const began = (each: ResultSummary): string => each.run.padStart(32, "0");
    const viewed = done.find((each) => each.analysis === results?.shown);
    return viewed ?? done.sort((left, right) => began(left).localeCompare(began(right))).at(-1);
  }

  /** Takes in the results of a project: each one without a plot gets one, and one is put in view. */
  private take(
    directory: string,
    list: ResultSummary[],
    operating: OperatingData | undefined,
    failedLive: boolean,
  ): void {
    const tab = this.store.get().tabs.find((each) => each.directory === directory);
    if (tab === undefined) {
      return;
    }
    const subjects = new Subjects(this.store.sheet(directory));
    let board = Results.named(tab.results.board, subjects);
    for (const newest of Fronts.newest(list)) {
      const { analysis } = newest;
      const known = Fronts.of(tab.results, analysis)?.run;
      // A result that is new comes to the front, and so does the newest when the one in front is gone.
      const news = !tab.results.list.some((each) => each.run === newest.run);
      const wantedFront = news && (tab.results.list.length > 0 || board.expected.includes(analysis));
      const gone = !list.some((each) => each.analysis === analysis && each.number === board.front[analysis]);
      if (newest.number !== undefined && (wantedFront || gone)) {
        board = Board.brought(board, analysis, newest.number);
      }
      const summary = Fronts.of({ list, board }, analysis) ?? newest;
      const held = board.cards.some((card) => card.analysis === analysis);
      if (held && known !== summary.run) {
        board = Board.throughout(board, (card) =>
          card.analysis === analysis ? Results.kept(card, Plot.followed(card, subjects)) : card,
        );
      }
      // A new result is not left with plots of what is no longer on the drawing.
      const fresh = board.expected.includes(analysis) || (known !== undefined && known !== summary.run);
      if (fresh && summary.signals.length > 0) {
        const { curves } = this.starting(summary, subjects);
        board = Board.revived(board, analysis, (curve) => subjects.has(curve), curves);
      }
      // A plot is made for a run the person started, and for a result of a project that has no board yet.
      const wanted = board.expected.includes(analysis) || (known === undefined && board.file !== "read");
      if (!held && wanted && analysis !== "op" && summary.signals.length > 0) {
        board = Board.started(board, analysis, this.starting(summary, subjects));
      } else if (held) {
        board = { ...board, expected: board.expected.filter((each) => each !== analysis) };
      }
    }
    // A look at the results never changes what is in view: it only chooses when nothing has been.
    const asked = list.find((each) => each.analysis === tab.design.run.analysis);
    const first = tab.results.shown === undefined && list.length > 0;
    const shown = tab.results.shown ?? (asked ?? list.at(-1))?.analysis;
    this.view({ list, shown, board, operating }, directory);
    // The area opens by itself when there is something to tell: a result, or a live run that failed and is none.
    if ((first || failedLive) && this.store.get().active === directory) {
      this.area({ open: true });
    }
  }

  /** What a new plot of `summary` shows. */
  private starting(summary: ResultSummary, subjects: Subjects): PlotState {
    const curves = Scattering.first(summary.analysis, summary.signals);
    // A noise density spans decades.
    const logarithmicY = summary.analysis === "noise" ? [...new Set(summary.signals.map((each) => each.unit))] : [];
    return Plot.followed({ ...Plot.of(curves), logarithmicY }, subjects);
  }

  /** `card` with what `plot` holds; the same card when `plot` is what it was. */
  private static kept(card: Card, plot: PlotState): Card {
    return plot === card ? card : { ...card, ...plot };
  }
}
