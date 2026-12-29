/** What the core answers of an expression or a measurement, and the functions there are. */

import type { Json } from "./Json";
import { ResultAnswers, type ResultSummary, type Signal } from "./ResultAnswers";

/** The part of a text at fault, and what is wrong. */
export interface Fault {
  readonly from: number;
  readonly to: number;
  readonly message: string;
}

/** What a text gave: a curve, a number, a fault of the text, or why there is no value. */
export type Answered =
  | { readonly kind: "signal"; readonly signal: Signal }
  | { readonly kind: "number"; readonly value: number; readonly unit: string; readonly note: string | undefined }
  | { readonly kind: "fault"; readonly fault: Fault }
  | { readonly kind: "reason"; readonly reason: string };

/** One function of an expression. */
export interface FunctionEntry {
  readonly name: string;
  readonly title: string;
  /** Whether it gives one number rather than a curve. */
  readonly measure: boolean;
  /** How many curves it takes. */
  readonly curves: number;
  /** The least numbers it asks after its curves. */
  readonly required: number;
  /** What the numbers it may take are called. */
  readonly numbers: readonly string[];
  readonly needs: "any" | "time" | "response" | "density";
}

/** Reading the answers, and choosing the functions of a result. */
export class Computed {
  /** What a text gave. */
  public static answered(json: Json): Answered {
    const fields = json.object();
    if ("signal" in fields) {
      return { kind: "signal", signal: ResultAnswers.signal(json.field("signal")) };
    }
    if ("number" in fields) {
      const number = json.field("number");
      const value = number.field("value").number();
      const note = number.field("note").optional((each) => each.text());
      return { kind: "number", value, unit: number.field("unit").text(), note };
    }
    if ("fault" in fields) {
      const fault = json.field("fault");
      const read = (name: string) => fault.field(name).number();
      return {
        kind: "fault",
        fault: { from: read("from"), to: read("to"), message: fault.field("message").text() },
      };
    }
    return { kind: "reason", reason: json.field("reason").text() };
  }

  /** The functions there are. */
  public static functions(json: Json): FunctionEntry[] {
    return json.list((each) => ({
      name: each.field("name").text(),
      title: each.field("title").text(),
      measure: each.field("measure").boolean(),
      curves: each.field("curves").number(),
      required: each.field("least").number() - each.field("curves").number(),
      numbers: each.field("numbers").list((number) => number.text()),
      needs: each.field("needs").choice(["any", "time", "response", "density"]),
    }));
  }

  /** The measurements that fit a result: its scale, and over frequency whether it is of noise. */
  public static measurements(functions: readonly FunctionEntry[], summary: ResultSummary): FunctionEntry[] {
    const unit = summary.scale?.unit;
    const noise = summary.analysis === "noise";
    const allowed = { any: true, time: unit === "s", response: unit === "Hz" && !noise, density: noise };
    return functions.filter((each) => each.measure && allowed[each.needs]);
  }

  /** The text cut where it is at fault. */
  public static marked(text: string, fault: Fault): { before: string; at: string; after: string } {
    const at = text.slice(fault.from, fault.to);
    return { before: text.slice(0, fault.from), at: at === "" ? " " : at, after: text.slice(fault.to) };
  }
}
