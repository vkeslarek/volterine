/**
 * The board of a project: its plots, where they stand on twelve columns, and what is done with them. Every change makes
 * a new board. A change of the board has its own undo, apart from the drawing, and keeps the board whole as it was.
 * Looking (zoom, cursors, scroll) is no change: it is kept, and nothing of it is to be saved or undone.
 */

import { Curves, type Curve, type CurveName } from "./Curve";
import { Plot, type Cursor, type PlotState } from "./Plot";
import type { ScopeSettings } from "./Scope";
import type { ResultAnalysis } from "./ResultAnswers";
import { ANALYSIS_TITLES } from "./RunWords";

/** The kinds of plot; logic tracks will be one more. */
export const PLOT_KINDS = ["curves", "histogram", "scatter", "reflection"] as const;

/** One kind of plot. */
export type PlotKind = (typeof PLOT_KINDS)[number];

/** The charts of a reflection. */
export const CHARTS = ["smith", "polar"] as const;

/** A place on the grid, in columns and rows. */
export interface Place {
  readonly column: number;
  readonly row: number;
  readonly width: number;
  readonly height: number;
}

/** One plot of the board: what it shows of one analysis and where it stands. */
export interface Card extends PlotState {
  readonly id: number;
  readonly analysis: ResultAnalysis;
  readonly kind: PlotKind;
  /** The name the person gave; empty for none. */
  readonly title: string;
  readonly place: Place;
  /** Whether it shares its range and cursors with the other linked plots of its analysis. */
  readonly linked: boolean;
  /** How many bins a histogram has. */
  readonly bins: number;
  /** The chart of a reflection. */
  readonly chart: (typeof CHARTS)[number];
}

/** The board and what of it is not on disk. */
export interface BoardState {
  readonly cards: readonly Card[];
  /** The plot the signal list and the keys act on. */
  readonly selected: number | undefined;
  /** The whole board before each change, the last made last; and before each undone. */
  readonly past: readonly (readonly Card[])[];
  readonly future: readonly (readonly Card[])[];
  /** How many changes the person made, and how many of them are saved. */
  readonly revision: number;
  readonly saved: number;
  /** What the project had of `plots.json` when it was opened; `newer` is of a newer Volterine. */
  readonly file: "none" | "read" | "broken" | "newer";
  /** Whether what is looked at differs from what is on disk. */
  readonly looked: boolean;
  /** How far down the plots are scrolled, in pixels. */
  readonly scroll: number;
  /** What the scope of a live run is set to; absent until it is set. */
  readonly scope?: ScopeSettings | undefined;
  /** Where a plot being dragged would land, shown and not yet made. */
  readonly preview: { readonly id: number; readonly place: Place } | undefined;
  /** The analyses whose run was started and have no plot made for them yet. */
  readonly expected: readonly ResultAnalysis[];
  /**
   * Which result of each analysis the plots of `cards` are of, by its number. Every result has plots of its own: those
   * of the others stand `aside`, by analysis and number.
   */
  readonly front: Readonly<Partial<Record<ResultAnalysis, number>>>;
  readonly aside: Readonly<Record<string, readonly Card[]>>;
}

/** The columns of the grid. */
export const COLUMNS = 12;

/** The narrowest, lowest and highest a plot is. */
export const LIMITS = { width: 3, height: 4, rows: 24 } as const;

/** The size of a plot added by hand and of the first of an analysis. */
const ADDED = { width: 6, height: 7 } as const;

/** How many curves each kind of plot holds: a new one beyond takes the place of the oldest. */
const CAPACITY: Readonly<Record<PlotKind, number>> = {
  curves: Infinity,
  histogram: 1,
  scatter: 2,
  reflection: 0,
};

/** The fields of a plot that linked plots share. */
const SHARED = ["x", "logarithmicX", "a", "b"] as const;

/** The fields of a plot that are how it is looked at. */
const LOOKS: ReadonlySet<string> = new Set(["x", "y", "typed", "cut", "belongs", "a", "b"]);

/** The changes that can be undone. */
const REMEMBERED = 100;

/** The type of a curve dragged from a legend. */
export const CARRIED = "application/x-volterine-curve";

/** The board. */
export class Board {
  /** A board of `cards` as read from the project, or an empty one. */
  public static of(cards: readonly Card[], file: BoardState["file"], scroll = 0): BoardState {
    const unmade = {
      selected: undefined,
      past: [],
      future: [],
      revision: 0,
      saved: 0,
      expected: [],
      front: {},
      aside: {},
    };
    return { ...unmade, cards, file, scroll: Board.count(scroll, 0, 1e6, 0), looked: false, preview: undefined };
  }

  /**
   * The one rule of what a count may be: a whole number from `least` to `most`, the nearest to `value`; `otherwise`
   * for what is no number.
   */
  public static count(value: number, least: number, most: number, otherwise: number): number {
    return Number.isFinite(value) ? Math.min(most, Math.max(least, Math.round(value))) : otherwise;
  }

  /** The bins of a histogram. */
  public static bins(wanted: number): number {
    return Board.count(wanted, 5, 500, 40);
  }

  /** `place` kept on the grid. */
  public static legal(place: Place): Place {
    const width = Board.count(place.width, LIMITS.width, COLUMNS, ADDED.width);
    const height = Board.count(place.height, LIMITS.height, LIMITS.rows, ADDED.height);
    const column = Board.count(place.column, 0, COLUMNS - width, 0);
    return { column, row: Board.count(place.row, 0, 10_000, 0), width, height };
  }

  /** `cards` as read from a file, with what no plot may hold set right. */
  public static repaired(cards: readonly Card[]): Card[] {
    const counted = cards.map((card) => ({
      ...card,
      bins: Board.bins(card.bins),
      place: Board.legal(card.place),
      curves: card.curves.map((curve) => ({ ...curve, colour: Board.count(curve.colour, 0, 1000, 0) })),
    }));
    return Board.arranged(counted);
  }

  /** Whether `board` holds changes of the person that are not saved. */
  public static dirty(board: BoardState): boolean {
    return board.revision !== board.saved;
  }

  /** The plot that acts for `analysis`: the selected one when it is of it, else its first of curves. */
  public static current(board: BoardState, analysis: ResultAnalysis | undefined): Card | undefined {
    const own = board.cards.filter((card) => card.analysis === analysis && card.kind !== "reflection");
    const selected = own.find((card) => card.id === board.selected);
    return selected ?? Board.ordered(own).find((card) => card.kind === "curves") ?? Board.ordered(own)[0];
  }

  /** `cards` from the top, left to right. */
  public static ordered(cards: readonly Card[]): Card[] {
    return [...cards].sort((one, other) => one.place.row - other.place.row || one.place.column - other.place.column);
  }

  /** The plots shown: the whole board, or those of `analysis` alone moved up together. */
  public static shown(cards: readonly Card[], analysis: ResultAnalysis | undefined): Card[] {
    return Board.ordered(analysis === undefined ? cards : Board.risen(cards.filter((c) => c.analysis === analysis)));
  }

  /** The rows that `cards` take. */
  public static rows(cards: readonly Card[]): number {
    return Math.max(0, ...cards.map(({ place }) => place.row + place.height));
  }

  /** `board` with the plot `id` as `change` makes it, a change of the person; linked plots follow what they share. */
  public static changed(board: BoardState, id: number, change: (card: Card) => Card): BoardState {
    const old = board.cards.find((card) => card.id === id);
    const next = old && Board.holding(change(old));
    if (old === undefined || next === undefined || next === old) {
      return board;
    }
    const shared = next.linked && SHARED.some((field) => next[field] !== old[field]);
    const cards = board.cards.map((card) => {
      if (card.id === id) {
        return next;
      }
      return shared && card.linked && card.analysis === next.analysis ? Board.following(card, next) : card;
    });
    return Board.onlyLooks(old, next) ? { ...board, cards, looked: true } : Board.stepped(board, cards);
  }

  /** `board` scrolled `scroll` pixels down. */
  public static scrolled(board: BoardState, scroll: number): BoardState {
    const down = Board.count(scroll, 0, 1e6, 0);
    return down === board.scroll ? board : { ...board, scroll: down, looked: true };
  }

  /** `board` with every plot, those that undo and redo would bring too, as `map` makes it. */
  public static throughout(board: BoardState, map: (card: Card) => Card): BoardState {
    const each = (cards: readonly Card[]) => cards.map(map);
    const cards = each(board.cards);
    if (cards.every((card, place) => card === board.cards[place])) {
      return board;
    }
    return { ...board, cards, past: board.past.map(each), future: board.future.map(each) };
  }

  /**
   * `board` as a new result of `analysis` finds it: the curves whose signal left the drawing are dropped, and when no
   * plot of the analysis has one left that lives, the first shows `probes`, as after a first run.
   */
  public static revived(
    board: BoardState,
    analysis: ResultAnalysis,
    alive: (curve: CurveName) => boolean,
    probes: readonly Curve[],
  ): BoardState {
    const plots = board.cards.filter((card) => card.analysis === analysis && card.kind === "curves");
    const curves = plots.flatMap((card) => card.curves);
    if (curves.every(alive)) {
      return board;
    }
    const empty = curves.some(alive) ? undefined : plots[0]?.id;
    return Board.throughout(board, (card) => {
      if (card.analysis !== analysis) {
        return card;
      }
      const dead = card.curves.filter((curve) => !alive(curve));
      const left = dead.reduce((plot, curve) => ({ ...plot, ...Plot.removed(plot, curve) }), card);
      return card.id === empty ? { ...left, curves: probes } : left;
    });
  }

  /** The name under which the plots of one result stand aside. */
  public static keyOf(analysis: ResultAnalysis, number: number): string {
    return `${analysis}-${String(number)}`;
  }

  /**
   * `board` with the plots of the result `number` of `analysis` in place of those of the one in front, which stand
   * aside. A result that had none takes a copy of them, so a plot is set up once; from then on each is its own. No undo
   * brings back the plots of another result.
   */
  public static brought(board: BoardState, analysis: ResultAnalysis, number: number): BoardState {
    const old = board.front[analysis];
    const front = { ...board.front, [analysis]: number };
    if (old === number) {
      return board;
    }
    if (old === undefined) {
      return { ...board, front };
    }
    const key = Board.keyOf(analysis, number);
    const here = board.cards.filter((card) => card.analysis === analysis);
    const held = board.aside[key];
    const rest = Object.fromEntries(Object.entries(board.aside).filter(([each]) => each !== key));
    const aside = { ...rest, [Board.keyOf(analysis, old)]: here };
    let free = Board.freeId(board);
    const loaded = held === undefined ? here : held.map((card) => ({ ...card, id: free++ }));
    const over = (cards: readonly Card[]) => [...cards.filter((card) => card.analysis !== analysis), ...loaded];
    return {
      ...board,
      front,
      aside,
      cards: Board.apart(over(board.cards)),
      past: board.past.map(over),
      future: board.future.map(over),
      preview: undefined,
      looked: true,
    };
  }

  /** `board` without the plots that stand aside for results that are gone; `held` has those there are, by `keyOf`. */
  public static cleared(board: BoardState, held: ReadonlySet<string>): BoardState {
    const aside = Object.fromEntries(Object.entries(board.aside).filter(([key]) => held.has(key)));
    const same = Object.keys(aside).length === Object.keys(board.aside).length;
    return same ? board : { ...board, aside, looked: true };
  }

  /** `board` with the plot `id` as `change` makes it, a change the data brought: nothing to save by itself. */
  public static settled(board: BoardState, id: number, change: (card: Card) => Card): BoardState {
    const cards = board.cards.map((card) => (card.id === id ? change(card) : card));
    return cards.every((card, place) => card === board.cards[place]) ? board : { ...board, cards };
  }

  /** `board` with a plot of `analysis` and `kind` that shows `plot`, placed where it fits; it is selected. */
  public static added(board: BoardState, analysis: ResultAnalysis, kind: PlotKind, plot: PlotState): BoardState {
    const id = Board.freeId(board);
    const curves = plot.curves.slice(0, CAPACITY[kind]);
    const card = Board.fresh(board, id, analysis, kind, { ...plot, curves }, ADDED.width);
    const next = Board.stepped(board, [...board.cards, card]);
    return { ...next, selected: id };
  }

  /**
   * `board` with the plots a result of `analysis` starts with, `plot` for its curves: the whole width, and beside it the
   * chart of the reflections of S parameters. Made by the run, not by the person: nothing to save or undo.
   */
  public static started(board: BoardState, analysis: ResultAnalysis, plot: PlotState): BoardState {
    // One place of the whole width, which the two plots of S parameters share.
    const whole = Board.fresh(board, Board.freeId(board), analysis, "curves", plot, COLUMNS);
    const { id, place } = whole;
    const width = 7;
    const chart = { column: width, row: place.row, width: COLUMNS - width, height: place.height };
    const made: Card[] =
      analysis === "sp"
        ? [
            { ...whole, place: { ...place, width } },
            { ...whole, id: id + 1, kind: "reflection", curves: [], place: chart },
          ]
        : [whole];
    // Plots that no undo takes away: they stand in every board that can be come back to.
    const append = (cards: readonly Card[]) => [...cards, ...made];
    return {
      ...board,
      cards: Board.apart(append(board.cards)),
      past: board.past.map(append),
      future: board.future.map(append),
      expected: board.expected.filter((each) => each !== analysis),
    };
  }

  /** `board` with a copy of the plot `id`. */
  public static duplicated(board: BoardState, id: number): BoardState {
    const card = board.cards.find((each) => each.id === id);
    if (card === undefined) {
      return board;
    }
    const copy = { ...card, id: Board.freeId(board) };
    const place = Board.free(board.cards, card.place.width, card.place.height);
    const next = Board.stepped(board, [...board.cards, { ...copy, place }]);
    return { ...next, selected: copy.id };
  }

  /** `board` without the plot `id`. */
  public static removed(board: BoardState, id: number): BoardState {
    const rest = board.cards.filter((card) => card.id !== id);
    return Board.stepped(board, Board.risen(rest));
  }

  /** `board` with the plot `id` called `title`. */
  public static titled(board: BoardState, id: number, title: string): BoardState {
    const cards = board.cards.map((card) => (card.id === id && card.title !== title ? { ...card, title } : card));
    return Board.stepped(board, cards);
  }

  /** `board` with the plot `id` at `place`, kept on the grid; what was there moves down. */
  public static placed(board: BoardState, id: number, place: Place): BoardState {
    const at = Board.legal(place);
    const moved = board.cards.map((card) => (card.id === id ? { ...card, place: at } : card));
    return Board.rearranged(board, Board.arranged(moved, id));
  }

  /**
   * `board` with the plot `id` taken one step of the arrows: a column to a side, or to the far side of the next plot
   * above or below, wherever that one stands. The same board when there is nowhere to go.
   */
  public static nudged(board: BoardState, id: number, [across, down]: readonly [number, number]): BoardState {
    const held = board.cards.find((card) => card.id === id);
    if (held === undefined) {
      return board;
    }
    const { place } = held;
    if (down === 0) {
      return Board.placed(board, id, { ...place, column: place.column + across });
    }
    const beside = Board.ordered(board.cards).filter(
      ({ place: other }) =>
        place.column < other.column + other.width &&
        other.column < place.column + place.width &&
        (down > 0 ? other.row >= place.row + place.height : other.row + other.height <= place.row),
    );
    const next = down > 0 ? beside[0]?.place : beside.at(-1)?.place;
    if (next === undefined) {
      return board;
    }
    return Board.placed(board, id, { ...place, row: down > 0 ? next.row + next.height : next.row });
  }

  /**
   * `board` with the plot `id` dragged to `place`. A plot in the way gives way once the dragged one has passed half its
   * height, and stands where it was until then.
   */
  public static moved(board: BoardState, id: number, place: Place): BoardState {
    const held = board.cards.find((card) => card.id === id);
    if (held === undefined) {
      return board;
    }
    let at = Board.legal(place);
    const down = at.row - held.place.row;
    const passed = new Map<number, Place>();
    for (const card of board.cards) {
      const other = card.place;
      const across = at.column < other.column + other.width && other.column < at.column + at.width;
      if (card.id === id || !across || down === 0) {
        continue;
      }
      const middle = other.row + other.height / 2;
      if (down > 0 && other.row >= held.place.row && middle <= at.row + at.height) {
        passed.set(card.id, { ...other, row: Math.max(0, other.row - held.place.height) });
      } else if (down < 0 && middle <= at.row && other.row < held.place.row && at.row < other.row + other.height) {
        at = { ...at, row: other.row + other.height };
      }
    }
    for (const other of passed.values()) {
      at = { ...at, row: Math.max(at.row, other.row + other.height) };
    }
    const cards = board.cards.map((card) => {
      const given = passed.get(card.id);
      return given === undefined ? card : { ...card, place: given };
    });
    const made = Board.placed({ ...board, cards }, id, at);
    // Back to where it stood is no change.
    return Board.rearranged(board, made.cards);
  }

  /**
   * The plots shown of `analysis`, each where it would stand with the plot being dragged let go. In the order they are
   * in now, so that the one held keeps the pointer.
   */
  public static landing(board: BoardState, analysis: ResultAnalysis | undefined): Card[] {
    const { preview } = board;
    const now = Board.shown(board.cards, analysis);
    if (preview === undefined) {
      return now;
    }
    const then = Board.shown(Board.moved(board, preview.id, preview.place).cards, analysis);
    return now.map((card) => then.find((each) => each.id === card.id) ?? card);
  }

  /** `board` with the curve `name` of the plot `from` taken to the plot `to`. */
  public static carried(board: BoardState, from: number, to: number, name: CurveName): BoardState {
    const target = board.cards.find((card) => card.id === to);
    const source = board.cards.find((card) => card.id === from);
    if (from === to || source?.analysis !== target?.analysis || target === undefined) {
      return board;
    }
    const cards = board.cards.map((card) => {
      if (card.id === from) {
        return { ...card, ...Plot.removed(card, name) };
      }
      return card.id === to ? Board.holding({ ...card, ...Plot.added(card, name) }) : card;
    });
    return Board.stepped(board, cards);
  }

  /** What a drag of the curve `name` of the plot `id` holds. */
  public static carrying(id: number, name: CurveName): string {
    return JSON.stringify([id, Curves.key(name)]);
  }

  /** `board` with the curve that `held` of a drag names taken to the plot `to`, before its curve `before` when given. */
  public static dropped(board: BoardState, held: string, to: number, before?: CurveName): BoardState {
    const curve = board.cards
      .flatMap((card) => card.curves.map((name) => ({ from: card.id, name })))
      .find(({ from, name }) => Board.carrying(from, name) === held);
    if (curve === undefined) {
      return board;
    }
    const taken = curve.from === to ? board : Board.carried(board, curve.from, to, curve.name);
    if (before === undefined) {
      return taken;
    }
    const cards = taken.cards.map((card) =>
      card.id === to ? { ...card, ...Plot.ordered(card, curve.name, before) } : card,
    );
    return taken === board ? Board.stepped(board, cards) : { ...taken, cards };
  }

  /** Why the curve that `held` names cannot be taken to the plot `to`, to be said; none when it can. */
  public static unwelcome(board: BoardState, held: string, to: number): string | undefined {
    const from = board.cards.find((card) => card.curves.some((name) => Board.carrying(card.id, name) === held));
    const target = board.cards.find((card) => card.id === to);
    if (from === undefined || target === undefined || from.analysis === target.analysis) {
      return undefined;
    }
    const [its, theirs] = [ANALYSIS_TITLES[from.analysis], ANALYSIS_TITLES[target.analysis]];
    return `A curve of the ${its} analysis cannot go into a plot of the ${theirs} analysis.`;
  }

  /**
   * The place a drag of `right` by `down` pixels gives `place`, shown `shown` pixels wide and high: moved by whole
   * columns and rows, or, with `sizing`, made larger.
   */
  public static dragged(
    place: Place,
    [right, down]: readonly [number, number],
    shown: { readonly width: number; readonly height: number },
    sizing: boolean,
  ): Place {
    const columns = Math.round(right / (shown.width / place.width));
    const rows = Math.round(down / (shown.height / place.height));
    return sizing
      ? { ...place, width: place.width + columns, height: place.height + rows }
      : { ...place, column: place.column + columns, row: place.row + rows };
  }

  /** `board` with the plot `id` sharing its range and cursors, or no longer. */
  public static linked(board: BoardState, id: number, linked: boolean): BoardState {
    const card = board.cards.find((each) => each.id === id);
    const other = board.cards.find((each) => each.id !== id && each.linked && each.analysis === card?.analysis);
    return Board.changed(board, id, (old) => ({
      ...(linked && other !== undefined ? Board.following(old, other) : old),
      linked,
    }));
  }

  /** `board` as it was before its last change, or, with `again`, before the last undo; looked at as it is now. */
  public static undone(board: BoardState, again = false): BoardState {
    const from = again ? board.future : board.past;
    const whole = from.at(-1);
    if (whole === undefined) {
      return board;
    }
    const remembered = whole.map((card) => {
      const now = board.cards.find((each) => each.id === card.id);
      return now === undefined ? card : Board.lookedAt(card, now);
    });
    // A plot a run made was added to it where it was free on the board of then.
    const cards = Board.apart(remembered);
    const rest = from.slice(0, -1);
    const past = again ? [...board.past, board.cards] : rest;
    const future = again ? rest : [...board.future, board.cards];
    return { ...board, cards, past, future, revision: board.revision + 1 };
  }

  /** `board` changed to `cards`, the board as it was remembered; the same board when no plot differs. */
  public static stepped(board: BoardState, cards: readonly Card[]): BoardState {
    const same = cards.length === board.cards.length && cards.every((card, place) => card === board.cards[place]);
    if (same) {
      return board;
    }
    const past = [...board.past, board.cards].slice(-REMEMBERED);
    return { ...board, cards: Board.apart(cards), past, future: [], revision: board.revision + 1 };
  }

  /** `board` with its plots placed as in `cards`; the same board when each stands where it did. */
  private static rearranged(board: BoardState, cards: readonly Card[]): BoardState {
    const same = cards.every((card) => {
      const was = board.cards.find((each) => each.id === card.id);
      return JSON.stringify(was?.place) === JSON.stringify(card.place);
    });
    return same ? board : Board.stepped(board, cards);
  }

  /** Whether `next` differs from `old` only in how it is looked at. */
  private static onlyLooks(old: Card, next: Card): boolean {
    const made = (card: Card) => JSON.stringify(Object.entries(card).filter(([key]) => !LOOKS.has(key)));
    return made(old) === made(next);
  }

  /**
   * `card`, of a board come back to, looked at as `now` is. A cursor that went out with its curve comes back with it.
   */
  private static lookedAt(card: Card, now: Card): Card {
    const cursor = (held: Cursor | undefined, current: Cursor | undefined): Cursor | undefined => {
      if (current !== undefined && card.curves.some((curve) => Curves.same(curve, current.curve))) {
        return current;
      }
      const gone = held !== undefined && !now.curves.some((curve) => Curves.same(curve, held.curve));
      return gone ? held : current;
    };
    const { x, y, typed, cut, belongs } = now;
    return { ...card, x, y, typed, cut, belongs, a: cursor(card.a, now.a), b: cursor(card.b, now.b) };
  }

  /** `card` with no more curves than its kind holds, the newest ones. */
  private static holding(card: Card): Card {
    const most = CAPACITY[card.kind];
    return card.curves.length > most ? { ...card, curves: card.curves.slice(card.curves.length - most) } : card;
  }

  /** A new plot, as wide as `width`, where it fits, with the range and cursors its linked neighbours have. */
  private static fresh(
    board: BoardState,
    id: number,
    analysis: ResultAnalysis,
    kind: PlotKind,
    plot: PlotState,
    width: number,
  ): Card {
    const place = Board.free(board.cards, width, ADDED.height);
    const card: Card = { ...plot, id, analysis, kind, title: "", place, linked: true, bins: 40, chart: "smith" };
    const other = board.cards.find((each) => each.linked && each.analysis === analysis);
    return other === undefined ? card : Board.following(card, other);
  }

  /** `card` with the range and cursors of `leader`, each cursor on its own curve. */
  private static following(card: Card, leader: Card): Card {
    const own = (cursor: Cursor | undefined): Cursor | undefined => {
      if (cursor === undefined) {
        return undefined;
      }
      const has = card.curves.some((curve) => Curves.same(curve, cursor.curve));
      return has ? cursor : { at: cursor.at, curve: card.curves[0] ?? cursor.curve };
    };
    const { x, logarithmicX } = leader;
    return { ...card, x, logarithmicX, a: own(leader.a), b: own(leader.b) };
  }

  /** The least number no plot has, nor had in what can be undone. */
  private static freeId(board: BoardState): number {
    const every = [board.cards, ...board.past, ...board.future, ...Object.values(board.aside)];
    const known = every.flatMap((cards) => cards.map((card) => card.id));
    return Math.max(0, ...known) + 1;
  }

  /** The first place from the top where a plot of this size covers none of `cards`. */
  private static free(cards: readonly Card[], width: number, height: number): Place {
    for (let row = 0; ; row += 1) {
      for (let column = 0; column + width <= COLUMNS; column += 1) {
        const place = { column, row, width, height };
        if (!cards.some((card) => Board.overlap(card.place, place))) {
          return place;
        }
      }
    }
  }

  /**
   * `cards` with none over another: one that covers an earlier one takes the first free place. The rule of every board
   * that becomes the current one.
   */
  private static apart(cards: readonly Card[]): Card[] {
    const stand: Card[] = [];
    for (const card of cards) {
      const { place } = card;
      const covers = stand.some((each) => Board.overlap(each.place, place));
      stand.push(covers ? { ...card, place: Board.free(stand, place.width, place.height) } : card);
    }
    return stand;
  }

  /** Whether two places cover a cell in common. */
  private static overlap(one: Place, other: Place): boolean {
    const across = one.column < other.column + other.width && other.column < one.column + one.width;
    return across && one.row < other.row + other.height && other.row < one.row + one.height;
  }

  /**
   * `cards` with the plot `held` where it is, the others moved down off it and each other, then all moved up; without
   * `held`, each off those above it.
   */
  private static arranged(cards: readonly Card[], held?: number): Card[] {
    const rest = Board.ordered(cards.filter((card) => card.id !== held));
    const stand: Card[] = cards.filter((card) => card.id === held);
    for (const card of rest) {
      let { place } = card;
      while (stand.some((each) => Board.overlap(each.place, place))) {
        place = { ...place, row: place.row + 1 };
      }
      stand.push(place === card.place ? card : { ...card, place });
    }
    const risen = Board.risen(stand);
    // In the order they were, which is that of the file.
    return cards.map((card) => risen.find((each) => each.id === card.id) ?? card);
  }

  /** `cards` with each moved up as far as nothing stands in its way, the upper ones first. */
  private static risen(cards: readonly Card[]): Card[] {
    const stand: Card[] = [];
    for (const card of Board.ordered(cards)) {
      let { place } = card;
      while (place.row > 0) {
        const up = { ...place, row: place.row - 1 };
        if (stand.some((each) => Board.overlap(each.place, up))) {
          break;
        }
        place = up;
      }
      stand.push(place === card.place ? card : { ...card, place });
    }
    return cards.map((card) => stand.find((each) => each.id === card.id) ?? card);
  }
}
