/** The board as `plots.json` holds it, written from the plots and read back with every value checked. */

import type { Range } from "../plot/AxisScale";
import { Board, CHARTS, PLOT_KINDS, type BoardState, type Card } from "./Board";
import type { Curve, CurveName, Subject } from "./Curve";
import { Json, ShapeError } from "./Json";
import { NUMBER_FORMS } from "./Levels";
import { SLOPES, type ScopeSettings } from "./Scope";
import type { Asked, Measure } from "./Measures";
import type { Cursor, Marker } from "./Plot";
import { RESULT_ANALYSES } from "./ResultAnswers";

/** The plots of `plots.json`. */
export class BoardDocument {
  /** The plots of `cards` to write: their numbers are this session's and are left out. */
  public static whole(board: BoardState): { readonly plots: object[]; readonly scroll: number; scope?: object } {
    const { cards, scroll, scope } = board;
    return { plots: BoardDocument.written(cards), scroll, ...(scope === undefined ? {} : { scope }) };
  }

  /** As [`BoardDocument.whole`], the plots alone. */
  public static written(cards: readonly Card[]): object[] {
    return cards.map((card) => Object.fromEntries(Object.entries(card).filter(([key]) => key !== "id")));
  }

  /** The board of a project just opened, from the answer of opening it, and what could not be read of it. */
  public static opened(answer: Json): { readonly board: BoardState; readonly fault: string | undefined } {
    const refused = answer.field("boardFault").optional((said) => said.text());
    const held = answer.field("board");
    if (refused !== undefined || held.isEmpty()) {
      const unread = answer.field("boardNewer").optional((said) => said.boolean()) === true ? "newer" : "broken";
      const file = refused === undefined ? "none" : unread;
      return { board: Board.of([], file), fault: refused };
    }
    try {
      const read = BoardDocument.read(held.field("plots"));
      const set = Board.repaired(read);
      const scroll = held.field("scroll").optional((down) => down.number()) ?? 0;
      const repaired = JSON.stringify(set) !== JSON.stringify(read);
      const fault = repaired ? "`plots.json` had values no plot can have: they are set right." : undefined;
      const scope = held.field("scope").optional((each) => BoardDocument.scope(each));
      return { board: { ...Board.of(set, "read", scroll), scope }, fault };
    } catch (error) {
      if (!(error instanceof ShapeError)) {
        throw error;
      }
      const fault = `\`plots.json\` is not valid: ${error.message.slice(error.message.indexOf(": ") + 2)}`;
      return { board: Board.of([], "broken"), fault };
    }
  }

  /** The plots that the file held; one that is not as expected refuses the whole. */
  public static read(json: Json): Card[] {
    let id = 0;
    return json.list((each) => BoardDocument.card(each, (id += 1)));
  }

  /** One plot. */
  private static card(json: Json, id: number): Card {
    const place = json.field("place");
    const at = (name: string) => place.field(name).number();
    return {
      id,
      analysis: json.field("analysis").choice(RESULT_ANALYSES),
      kind: json.field("kind").choice(PLOT_KINDS),
      title: json.field("title").text(),
      place: { column: at("column"), row: at("row"), width: at("width"), height: at("height") },
      linked: json.field("linked").boolean(),
      bins: json.field("bins").number(),
      chart: json.field("chart").choice(CHARTS),
      curves: json.field("curves").list((curve) => BoardDocument.curve(curve)),
      x: json.field("x").optional((range) => BoardDocument.range(range)),
      y: json.field("y").record((range) => BoardDocument.range(range)),
      cut: json.field("cut").record((cut) => ({
        before: cut.field("before").optional((range) => BoardDocument.range(range)),
      })),
      belongs: json.field("belongs").record((text) => text.text()),
      typed: json.field("typed").record((range) => BoardDocument.range(range)),
      logarithmicX: json.field("logarithmicX").optional((value) => value.boolean()),
      logarithmicY: json.field("logarithmicY").list((unit) => unit.text()),
      a: json.field("a").optional((cursor) => BoardDocument.cursor(cursor)),
      b: json.field("b").optional((cursor) => BoardDocument.cursor(cursor)),
      markers: json.field("markers").list((marker) => BoardDocument.marker(marker)),
      measures: json.field("measures").list((measure) => BoardDocument.measure(measure)),
      wrapped: json.field("wrapped").boolean(),
      table: json.field("table").boolean(),
    };
  }

  /** What a scope is set to. */
  private static scope(json: Json): ScopeSettings {
    const number = (value: Json) => value.number();
    return {
      per: json.field("per").optional(number),
      channels: json.field("channels").record((channel) => ({
        per: channel.field("per").number(),
        at: channel.field("at").number(),
      })),
      source: json.field("source").optional((value) => value.text()),
      slope: json.field("slope").choice(SLOPES),
      level: json.field("level").number(),
      single: json.field("single").boolean(),
      added: json.field("added").list((name) => ({
        subject: BoardDocument.subject(name.field("subject")),
        called: name.field("called").text(),
      })),
      removed: json.field("removed").list((key) => key.text()),
    };
  }

  /** A range of an axis. */
  private static range(json: Json): Range {
    return { from: json.field("from").number(), to: json.field("to").number() };
  }

  /** What a person chose, by its kind. */
  private static subject(json: Json): Subject {
    const kind = json.field("kind").choice(["probe", "terminal", "quantity", "expression", "net"] as const);
    const text = (name: string) => json.field(name).text();
    if (kind === "probe") {
      return { kind, id: text("id") };
    }
    if (kind === "terminal") {
      return { kind, terminal: text("terminal") };
    }
    if (kind === "quantity") {
      return { kind, name: text("name") };
    }
    if (kind === "expression") {
      return { kind, text: text("text") };
    }
    const terminals = json.field("terminals").list((terminal) => terminal.text());
    return { kind, terminals, label: json.field("label").optional((label) => label.text()) };
  }

  /** A choice and what it was called. */
  private static name(json: Json): CurveName {
    return { subject: BoardDocument.subject(json.field("subject")), called: json.field("called").text() };
  }

  /** A curve with its colour. */
  private static curve(json: Json): Curve {
    const form = json.field("form").optional((value) => value.choice(NUMBER_FORMS));
    return {
      ...BoardDocument.name(json),
      colour: json.field("colour").number(),
      ...(form === undefined ? {} : { form }),
    };
  }

  /** A cursor. */
  private static cursor(json: Json): Cursor {
    return { at: json.field("at").number(), curve: BoardDocument.name(json.field("curve")) };
  }

  /** A marker. */
  private static marker(json: Json): Marker {
    return { ...BoardDocument.cursor(json), name: json.field("name").text() };
  }

  /** A measurement. */
  private static measure(json: Json): Measure {
    const asked = json.field("asked");
    const kind = asked.field("kind").choice(["picked", "typed"] as const);
    const value: Asked =
      kind === "typed"
        ? { kind, text: asked.field("text").text() }
        : {
            kind,
            name: asked.field("name").text(),
            curves: asked.field("curves").list((curve) => BoardDocument.name(curve)),
            numbers: asked.field("numbers").list((number) => number.text()),
          };
    return { id: json.field("id").number(), asked: value, between: json.field("between").boolean() };
  }
}
