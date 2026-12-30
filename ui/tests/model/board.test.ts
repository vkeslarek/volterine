//! The board as a model: what is done to the plots is undone and kept whole, looking at them is no change, a dragged
//! plot lands where the others give way, counts are legal, linked plots share the scale and the cursors, and a family of
//! curves has one scale.

import { describe, expect, it } from "vitest";

import { Board, type BoardState, type Card } from "../../src/model/Board";
import { BoardDocument } from "../../src/model/BoardDocument";
import { Curves } from "../../src/model/Curve";
import { Json } from "../../src/model/Json";
import { Legend } from "../../src/model/Legend";
import { Plot } from "../../src/model/Plot";
import { PlotLayout } from "../../src/model/PlotLayout";
import type { ResultSummary, Signal } from "../../src/model/ResultAnswers";
import { States } from "../../src/model/State";
import { Studio } from "../../src/model/Studio";
import { Subjects } from "../../src/model/Subjects";
import { Bench as ModelBench } from "./support";

/** What the tests make of a board. */
class Made {
  /** A board with the plot a transient starts with, of the curves `names`. */
  public static started(...names: string[]): BoardState {
    const curves = names.map((name, colour) => ({ ...Curves.computed(name), colour }));
    return Board.started(Board.of([], "none"), "transient", Plot.of(curves));
  }

  public static card(board: BoardState, id: number): Card {
    const card = board.cards.find((each) => each.id === id);
    if (card === undefined) {
      throw new Error(`no plot ${String(id)}`);
    }
    return card;
  }

  /** Each plot's number with its place, as `id: column,row width×height`. */
  public static places(board: BoardState): string[] {
    return board.cards.map(({ id, place }) => {
      const { column, row, width, height } = place;
      return `${String(id)}: ${String(column)},${String(row)} ${String(width)}x${String(height)}`;
    });
  }

  /** A finished transient of `signals`. */
  public static result(signals: Signal[]): ResultSummary {
    return {
      ...{ analysis: "transient", run: "1", state: "done", rows: 2, reach: [0, 1], signals },
      ...{ scale: { name: "time", unit: "s", logarithmic: false }, readings: [], notes: [], elapsed: 1 },
      ...{ stale: false, gone: undefined, superseded: false, table: undefined, references: [] },
    };
  }

  public static names(board: BoardState, id: number): string[] {
    return Made.card(board, id).curves.map((curve) => curve.called);
  }
}

describe("the board", () => {
  it("arranging is undone apart from the view", () => {
    let board = Made.started("u", "v");
    // Looking is no change: nothing to save, nothing to undo.
    const cursor = { at: 1, curve: Curves.computed("u") };
    const looked = Board.changed(board, 1, (card) => ({ ...card, x: { from: 0, to: 2 }, a: cursor }));
    expect([Board.dirty(looked), looked.looked, looked.past.length]).toEqual([false, true, 0]);
    expect(Board.dirty(board)).toBe(false);
    board = Board.added(board, "transient", "curves", Plot.of([]));
    board = Board.duplicated(board, 1);
    expect(Made.places(board)).toEqual(["1: 0,0 12x7", "2: 0,7 6x7", "3: 0,14 12x7"]);
    // Moved onto the first: it takes the place, the other goes below, and nothing overlaps.
    board = Board.placed(board, 2, { column: 9, row: 0, width: 2, height: 30 });
    expect(Made.places(board)).toEqual(["1: 0,24 12x7", "2: 9,0 3x24", "3: 0,31 12x7"]);
    board = Board.carried(board, 1, 2, Curves.computed("v"));
    board = Board.titled(board, 2, "Output");
    board = Board.removed(board, 3);
    expect([Made.names(board, 1), Made.names(board, 2)]).toEqual([["u"], ["v"]]);
    // A zoom is no step of the board: it stays through every undo.
    board = Board.changed(board, 1, (card) => ({ ...card, x: { from: 1, to: 2 } }));
    board = Board.undone(board);
    expect(Made.places(board)).toContain("3: 0,31 12x7");
    board = Board.undone(board);
    board = Board.undone(board);
    expect([Made.card(board, 2).title, Made.names(board, 1), Made.names(board, 2)]).toEqual(["", ["u", "v"], []]);
    board = Board.undone(board);
    board = Board.undone(board);
    board = Board.undone(board);
    expect(Made.places(board)).toEqual(["1: 0,0 12x7"]);
    expect(Made.card(board, 1).x).toEqual({ from: 1, to: 2 });
    board = Board.undone(board, true);
    expect(Made.places(board)).toEqual(["1: 0,0 12x7", "2: 0,7 6x7"]);
    expect(Board.dirty(board)).toBe(true);
    // A change made after another stays through undo and redo, whatever touched the plot before.
    board = Board.added(Made.started("u", "v"), "transient", "curves", Plot.of([]));
    board = Board.carried(board, 1, 2, Curves.computed("v"));
    board = Board.changed(board, 1, (card) => ({ ...card, ...Plot.added(card, Curves.computed("v")) }));
    board = Board.undone(Board.undone(board), true);
    expect([Made.names(board, 1), Made.names(board, 2)]).toEqual([["u", "v"], ["v"]]);
    const measure = { id: 1, asked: { kind: "typed", text: "max(u)" }, between: false } as const;
    board = Board.changed(board, 2, (card) => ({ ...card, a: cursor, measures: [measure] }));
    board = Board.changed(board, 2, (card) => ({ ...card, ...Plot.removed(card, Curves.computed("v")) }));
    board = Board.undone(Board.undone(board), true);
    expect([Made.names(board, 2), Made.card(board, 2).measures, Made.card(board, 2).a]).toEqual([
      [],
      [measure],
      cursor,
    ]);
    // What is written is read back the same.
    const written: unknown = JSON.parse(JSON.stringify(BoardDocument.written(board.cards)));
    expect(BoardDocument.read(new Json(written))).toEqual(JSON.parse(JSON.stringify(board.cards)));
  });

  it("belongs to one result: a second starts with the first's plots, and each is changed by itself", () => {
    const first = Board.brought(Made.started("u"), "transient", 1);
    const second = Board.brought(first, "transient", 2);
    expect(second.cards).toEqual(first.cards);
    // Going from one result to another is a look, kept without a word: it leaves nothing to save.
    expect([Board.dirty(second), second.looked]).toEqual([Board.dirty(first), true]);
    expect(Board.cleared(second, new Set(["transient-2"])).aside).toEqual({});
    const changed = Board.titled(second, second.cards[0]?.id ?? 0, "second");
    const back = Board.brought(changed, "transient", 1);
    expect(back.cards.map((card) => card.title)).toEqual([""]);
    expect(Board.undone(back).cards.map((card) => card.title)).toEqual([""]);
    const written: unknown = JSON.parse(JSON.stringify(BoardDocument.whole(back)));
    const { board: read } = BoardDocument.opened(new Json({ board: written, boardFault: null }));
    expect(Board.brought(read, "transient", 2).cards[0]?.title).toBe("second");
    // A file of the version before holds one arrangement, which is that of the result in front.
    const old = { board: { plots: BoardDocument.written(first.cards), scroll: 0 }, boardFault: null };
    const given: unknown = JSON.parse(JSON.stringify(old));
    const opened = BoardDocument.opened(new Json(given)).board;
    expect([opened.cards.length, opened.aside]).toEqual([1, {}]);
  });

  it("no plot ever covers another, and an arrow passes the neighbour or does nothing", () => {
    // Random boards, the same at each run: whatever is done, with runs in between, undone and done again.
    let seed = 11;
    const any = (count: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return Math.floor(seed / 65536) % count;
    };
    const kinds = ["transient", "ac", "sp"] as const;
    const empty = Plot.of([]);
    const pressed = (board: BoardState, { id, place }: Card): BoardState => {
      const down = any(2) === 1;
      const next = Board.nudged(board, id, [0, down ? 1 : -1]);
      const way = down ? 1 : -1;
      const beyond = board.cards.filter(
        ({ place: other }) =>
          Math.max(place.column, other.column) < Math.min(place.column + place.width, other.column + other.width) &&
          (other.row - place.row) * way > 0,
      );
      const now = Made.card(next, id).place.row;
      const passed = beyond.some((each) => (now - Made.card(next, each.id).place.row) * way > 0);
      expect(
        beyond.length > 0 ? passed : next === board,
        `${String(id)} ${String(way)}: ${String(Made.places(board))}`,
      ).toBe(true);
      return next;
    };
    const done = (board: BoardState): BoardState => {
      const card = board.cards[any(board.cards.length)];
      const analysis = kinds[any(3)] ?? "ac";
      if (card === undefined) {
        return Board.started(board, analysis, empty);
      }
      const { id, place } = card;
      const actions = [
        () => Board.added(board, analysis, "curves", empty),
        () => Board.duplicated(board, id),
        () => Board.removed(board, id),
        () => Board.removed(board, id),
        () => Board.placed(board, id, { ...place, width: any(15), height: any(12) }),
        () => Board.moved(board, id, { ...place, column: any(12), row: any(60) - 5 }),
        () => (board.cards.some((each) => each.analysis === analysis) ? board : Board.started(board, analysis, empty)),
        () => pressed(board, card),
        () => Board.undone(Board.undone(board)),
        () => Board.undone(board, true),
      ];
      return actions[any(actions.length)]?.() ?? board;
    };
    const alone = Made.started("u");
    expect(Board.nudged(alone, 1, [1, 0])).toBe(alone);
    for (let made = 0; made < 60; made += 1) {
      let board = Made.started("u");
      for (let step = 0; step < 50; step += 1) {
        board = done(board);
        const cells = board.cards.flatMap(({ place }) =>
          Array.from({ length: place.width * place.height }, (_, cell) => {
            return (place.row + Math.floor(cell / place.width)) * 12 + place.column + (cell % place.width);
          }),
        );
        expect(new Set(cells).size, String(Made.places(board))).toBe(cells.length);
      }
    }
  });

  it("a dragged plot lands where the others give way, at half their height", () => {
    const board = Board.duplicated(Made.started("u"), 1);
    const place = { column: 0, row: 0, width: 12, height: 7 };
    expect(Board.moved(board, 1, { ...place, row: 3 })).toBe(board);
    expect(Made.places(Board.moved(board, 1, { ...place, row: 4 }))).toEqual(["1: 0,7 12x7", "2: 0,0 12x7"]);
    expect(Board.moved(board, 2, { ...place, row: 4 })).toBe(board);
    expect(Made.places(Board.moved(board, 2, { ...place, row: 3 }))).toEqual(["1: 0,7 12x7", "2: 0,0 12x7"]);
  });

  it("counts are whole and in reach, and a file that says otherwise is set right and told", () => {
    expect([Board.bins(500 * 0.5 * 0.5 * 0.5), Board.bins(900), Board.bins(Number.NaN)]).toEqual([63, 500, 40]);
    const [plot] = BoardDocument.written(Made.started("u").cards);
    const bad = { ...plot, bins: 31.25, place: { column: -2, row: 1_000_000, width: -5, height: 7 } };
    const held = { board: { plots: [bad], scroll: 0 }, boardFault: null };
    const { board, fault } = BoardDocument.opened(new Json(held));
    expect([Made.places(board), Made.card(board, 1).bins]).toEqual([["1: 0,0 3x7"], 31]);
    expect(fault).toContain("set right");
  });

  it("a refused count is not asked again, and of those that wait only the last is made", async () => {
    const asked: unknown[] = [];
    const answers: ((refusal: string) => void)[] = [];
    const studio = new Studio({
      call: (name, given) => {
        if (name !== "statistics") {
          return Promise.resolve(new Json({ results: [] }));
        }
        asked.push(given["bins"]);
        return new Promise((_, refuse) => {
          answers.push((refusal) => {
            refuse(new Error(refusal));
          });
        });
      },
      chooseFolder: undefined,
      bytes: () => Promise.resolve(new Float64Array()),
      guardClosing: () => () => undefined,
    });
    const summary = Made.result([]);
    const count = (bins: number) => {
      const request = { columns: [0], bins, from: undefined, to: undefined };
      return studio.results.statistics("/p", summary, request, 1).catch((error: unknown) => String(error));
    };
    const [first, second, third] = [count(10), count(20), count(30)];
    expect(await second).toBeUndefined();
    answers.shift()?.("no");
    await first;
    await new Promise((done) => setTimeout(done));
    answers.shift()?.("no");
    await third;
    await count(30);
    expect(asked).toEqual([10, 30]);
  });

  it("what is only looked at never asks to be saved, and a newer file only by leave", async () => {
    const asked: [string, unknown][] = [];
    const studio = new Studio({
      call: (name, given) => {
        asked.push([name, given["board"] === undefined ? "drawing" : "board"]);
        const kept = given["boardChanged"] === true && given["replaceBoard"] !== true;
        return Promise.resolve(new Json({ issues: [], inTheWay: [], nets: [], boardKept: kept }));
      },
      chooseFolder: undefined,
      bytes: () => Promise.resolve(new Float64Array()),
      guardClosing: () => () => undefined,
    });
    const open = (file: "read" | "newer") => {
      const board = { ...Made.started("u"), file };
      studio.store.set({
        tabs: [States.tab("/p", ModelBench.laid(ModelBench.sheet().design, "two", [0, 0]), undefined, board)],
        active: "/p",
      });
    };
    const zoom = () => {
      studio.results.change((plot) => ({ ...plot, x: { from: 0, to: 1 } }), 1);
    };
    open("newer");
    zoom();
    await studio.projects.save("/p");
    studio.projects.close("/p");
    expect([asked.splice(0).filter(([, what]) => what === "board"), studio.store.get().tabs.length]).toEqual([[], 0]);
    open("read");
    zoom();
    expect(studio.projects.unsaved()).toBe(false);
    studio.projects.close("/p");
    expect(asked.splice(0)).toContainEqual(["save_board", "board"]);
    // An entry a table did not read goes with a discard, and what was looked at is kept all the same.
    open("read");
    zoom();
    const owner = studio.store.tab()?.design.components[0];
    const entry = {
      component: owner?.id ?? "",
      model: owner?.model ?? "",
      where: "Points",
      said: "no value",
      readings: [],
    };
    studio.store.update({ held: { entry } });
    expect(studio.projects.unsaved()).toBe(true);
    studio.projects.close("/p", true);
    expect([asked.splice(0), studio.store.get().tabs]).toEqual([expect.arrayContaining([["save_board", "board"]]), []]);
    open("newer");
    studio.results.arrange((board) => Board.titled(board, 1, "Mine"));
    await studio.projects.save("/p");
    expect(studio.store.get().dialog.kind).toBe("replace-board");
    expect(studio.projects.unsaved()).toBe(true);
    await studio.projects.replaceBoard("/p");
    expect([studio.store.get().dialog.kind, studio.projects.unsaved()]).toEqual(["none", false]);
  });

  it("linked plots share the scale and the cursors", () => {
    let board = Made.started("u");
    board = Board.added(board, "transient", "curves", Plot.of([{ ...Curves.computed("v"), colour: 0 }]));
    const cursor = { at: 3, curve: Curves.computed("u") };
    board = Board.changed(board, 1, (card) => ({ ...card, x: { from: 0, to: 4 }, a: cursor }));
    expect([Made.card(board, 2).x, Made.card(board, 2).a?.at]).toEqual([{ from: 0, to: 4 }, 3]);
    // The cursor stands on a curve of the plot it is in.
    expect(Made.card(board, 2).a?.curve.called).toBe("v");
    board = Board.linked(board, 2, false);
    board = Board.changed(board, 1, (card) => ({ ...card, x: { from: 1, to: 2 } }));
    board = Board.changed(board, 2, (card) => ({ ...card, a: undefined }));
    expect([Made.card(board, 2).x, Made.card(board, 1).a?.at]).toEqual([{ from: 0, to: 4 }, 3]);
    board = Board.linked(board, 2, true);
    expect([Made.card(board, 2).x, Made.card(board, 2).a?.at]).toEqual([{ from: 1, to: 2 }, 3]);
    // A histogram holds one curve: the newest.
    board = Board.added(board, "transient", "histogram", Plot.of([{ ...Curves.computed("u"), colour: 0 }]));
    board = Board.changed(board, 3, (card) => ({ ...card, ...Plot.added(card, Curves.computed("v")) }));
    expect(Made.names(board, 3)).toEqual(["v"]);
  });

  it("a family is one scale and one legend", () => {
    const signal = (name: string, column: number, varied?: number): Signal => ({
      ...{ name, unit: "V", kind: "quantity", terminals: [], probe: undefined, column },
      ...{ phase: undefined, unwrapped: undefined },
      ...(varied === undefined ? {} : { varied }),
    });
    const signals = [signal("out@1", 0, 1000), signal("out@2", 1, 2000), signal("in", 2), signal("out@3", 3, 5000)];
    const curves = signals.map((each, colour) => ({ ...Curves.of(each), colour }));
    const entries = Legend.entries(curves, signals, new Subjects(undefined));
    expect(entries.map((entry) => entry.name)).toEqual(["3 curves, 1 k to 5 k", "in"]);
    expect(entries[0]?.family?.curves).toHaveLength(3);
    const answered = Made.result(signals);
    const plot = Plot.of(curves);
    const subjects = new Subjects(undefined);
    const frames = PlotLayout.frames(plot, answered, 400, 300, subjects);
    const none = { kind: "samples", x: new Float64Array(), y: new Float64Array() } as const;
    const traces = new Map(signals.map((each) => [each.column, none]));
    const [pane] = PlotLayout.panes(plot, answered, frames, traces, ["red", "blue"]);
    expect(pane?.curves.map((curve) => curve.colour)).toEqual([
      "color-mix(in oklab, red 0%, blue)",
      "color-mix(in oklab, red 25%, blue)",
      "red",
      "color-mix(in oklab, red 100%, blue)",
    ]);
  });
});
