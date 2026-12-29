/**
 * The board of a project: its plots, where they stand on twelve columns, and what is done with them. Every change makes
 * a new board. What a person does to the plots themselves (add, title, move, size, copy, take out, carry a curve) has its
 * own undo, apart from the drawing and from what each plot shows.
 */

import { Curves, type CurveName } from "./Curve";
import { Plot, type Cursor, type PlotState } from "./Plot";
import type { ResultAnalysis } from "./ResultAnswers";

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

/** One thing done to the plots, with the plots it touched as they were and as they became; absent where there is none. */
export interface Step {
  readonly before: ReadonlyMap<number, Card | undefined>;
  readonly after: ReadonlyMap<number, Card | undefined>;
}

/** The board and what of it is not on disk. */
export interface BoardState {
  readonly cards: readonly Card[];
  /** The plot the signal list and the keys act on. */
  readonly selected: number | undefined;
  readonly past: readonly Step[];
  readonly future: readonly Step[];
  /** How many changes the person made, and how many of them are saved. */
  readonly revision: number;
  readonly saved: number;
  /** What the project had of `plots.json` when it was opened. */
  readonly file: "none" | "read" | "broken";
  /** The analyses whose run was started and have no plot made for them yet. */
  readonly expected: readonly ResultAnalysis[];
}

/** The columns of the grid. */
export const COLUMNS = 12;

/** The narrowest, lowest and highest a plot is. */
export const LIMITS = { width: 3, height: 4, rows: 24 } as const;

/** The size of a plot added by hand and of the first of an analysis. */
const ADDED = { width: 6, height: 7 } as const;

/** How many curves each kind of plot holds: a new one beyond takes the place of the oldest. */
const CAPACITY: Readonly<Record<PlotKind, number>> = { curves: Infinity, histogram: 1, scatter: 2, reflection: 0 };

/** The fields of a plot that linked plots share. */
const SHARED = ["x", "logarithmicX", "a", "b"] as const;

/** The type of a curve dragged from a legend. */
export const CARRIED = "application/x-volterine-curve";

/** The board. */
export class Board {
  /** A board of `cards` as read from the project, or an empty one. */
  public static of(cards: readonly Card[], file: BoardState["file"]): BoardState {
    return { cards, selected: undefined, past: [], future: [], revision: 0, saved: 0, file, expected: [] };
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
    return { ...board, cards, revision: board.revision + 1 };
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
    const next = Board.stepped(board, [...board.cards, card], [id]);
    return { ...next, selected: id };
  }

  /**
   * `board` with the plots a result of `analysis` starts with, `plot` for its curves: the whole width, and beside it the
   * chart of the reflections of S parameters. Made by the run, not by the person: nothing to save or undo.
   */
  public static started(board: BoardState, analysis: ResultAnalysis, plot: PlotState): BoardState {
    const width = analysis === "sp" ? 7 : COLUMNS;
    const curves = Board.fresh(board, Board.freeId(board), analysis, "curves", plot, width);
    const cards = [...board.cards, curves];
    if (analysis === "sp") {
      const id = curves.id + 1;
      const place = { ...curves.place, column: width, width: COLUMNS - width };
      cards.push({ ...curves, id, kind: "reflection", curves: [], place });
    }
    return { ...board, cards, expected: board.expected.filter((each) => each !== analysis) };
  }

  /** `board` with a copy of the plot `id`. */
  public static duplicated(board: BoardState, id: number): BoardState {
    const card = board.cards.find((each) => each.id === id);
    if (card === undefined) {
      return board;
    }
    const copy = { ...card, id: Board.freeId(board) };
    const place = Board.free(board.cards, card.place.width, card.place.height);
    const next = Board.stepped(board, [...board.cards, { ...copy, place }], [copy.id]);
    return { ...next, selected: copy.id };
  }

  /** `board` without the plot `id`. */
  public static removed(board: BoardState, id: number): BoardState {
    const rest = board.cards.filter((card) => card.id !== id);
    return Board.stepped(board, Board.risen(rest), [id]);
  }

  /** `board` with the plot `id` called `title`. */
  public static titled(board: BoardState, id: number, title: string): BoardState {
    const cards = board.cards.map((card) => (card.id === id && card.title !== title ? { ...card, title } : card));
    return Board.stepped(board, cards, [id]);
  }

  /** `board` with the plot `id` at `place`, kept on the grid; what was there moves down. */
  public static placed(board: BoardState, id: number, place: Place): BoardState {
    const width = Math.round(Math.min(COLUMNS, Math.max(LIMITS.width, place.width)));
    const height = Math.round(Math.min(LIMITS.rows, Math.max(LIMITS.height, place.height)));
    const column = Math.round(Math.min(COLUMNS - width, Math.max(0, place.column)));
    const row = Math.round(Math.max(0, place.row));
    const moved = board.cards.map((card) =>
      card.id === id ? { ...card, place: { column, row, width, height } } : card,
    );
    return Board.stepped(board, Board.arranged(moved, id), [id]);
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
    return Board.stepped(board, cards, [from, to]);
  }

  /** What a drag of the curve `name` of the plot `id` holds. */
  public static carrying(id: number, name: CurveName): string {
    return JSON.stringify([id, Curves.key(name)]);
  }

  /** `board` with the curve that `held` of a drag names taken to the plot `to`. */
  public static dropped(board: BoardState, held: string, to: number): BoardState {
    const curve = board.cards
      .flatMap((card) => card.curves.map((name) => ({ from: card.id, name })))
      .find(({ from, name }) => Board.carrying(from, name) === held);
    return curve === undefined ? board : Board.carried(board, curve.from, to, curve.name);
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

  /** `board` with the last thing done to the plots undone, or, with `again`, the last undone done again. */
  public static undone(board: BoardState, again = false): BoardState {
    const from = again ? board.future : board.past;
    const step = from.at(-1);
    if (step === undefined) {
      return board;
    }
    const [wanted, held] = again ? [step.after, step.before] : [step.before, step.after];
    let cards = [...board.cards];
    for (const [id, card] of wanted) {
      const was = held.get(id);
      if (card === undefined) {
        cards = cards.filter((each) => each.id !== id);
      } else if (was === undefined) {
        cards.push(card);
      } else {
        // Only what the step changed: what the plot shows since stays.
        const back = Object.entries(card).filter(([key]) => Reflect.get(card, key) !== Reflect.get(was, key));
        cards = cards.map((each) => (each.id === id ? { ...each, ...Object.fromEntries(back) } : each));
      }
    }
    const rest = from.slice(0, -1);
    const past = again ? [...board.past, step] : rest;
    const future = again ? rest : [...board.future, step];
    return { ...board, cards, past, future, revision: board.revision + 1 };
  }

  /** `board` with `cards` as the person made them, remembered with the plots that differ; `touched` are looked at. */
  private static stepped(board: BoardState, cards: readonly Card[], touched: readonly number[]): BoardState {
    const ids = new Set([...touched, ...cards.map((card) => card.id), ...board.cards.map((card) => card.id)]);
    const before = new Map<number, Card | undefined>();
    const after = new Map<number, Card | undefined>();
    for (const id of ids) {
      const was = board.cards.find((card) => card.id === id);
      const is = cards.find((card) => card.id === id);
      if (was !== is) {
        before.set(id, was);
        after.set(id, is);
      }
    }
    if (before.size === 0) {
      return board;
    }
    const past = [...board.past, { before, after }];
    return { ...board, cards, past, future: [], revision: board.revision + 1 };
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
    const known = [...board.past, ...board.future].flatMap((step) => [...step.before.keys()]);
    return Math.max(0, ...board.cards.map((card) => card.id), ...known) + 1;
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

  /** Whether two places cover a cell in common. */
  private static overlap(one: Place, other: Place): boolean {
    const across = one.column < other.column + other.width && other.column < one.column + one.width;
    return across && one.row < other.row + other.height && other.row < one.row + one.height;
  }

  /** `cards` with the plot `held` where it is, the others moved down off it and each other, then all moved up. */
  private static arranged(cards: readonly Card[], held: number): Card[] {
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
