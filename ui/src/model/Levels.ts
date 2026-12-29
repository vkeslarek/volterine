/** How the value of a digital signal is written: a bit as 0 or 1, a bus as a number in the form chosen for it. */

import type { Signal } from "./ResultAnswers";

/** The forms a bus is written in. */
export const NUMBER_FORMS = ["hex", "decimal", "signed", "binary"] as const;

/** One form. */
export type NumberForm = (typeof NUMBER_FORMS)[number];

/** What each form is called. */
export const FORM_TITLES: Readonly<Record<NumberForm, string>> = {
  hex: "Hexadecimal",
  decimal: "Decimal",
  signed: "Signed decimal",
  binary: "Binary",
};

/** The bits of the widest value a result holds without rounding. */
const EXACT = 53;

/** Writing levels. */
export class Levels {
  /**
   * The value of a signal of `bits` in `form`; one too wide to be held whole is marked as near it. A signal of a type
   * with states is a digit of as many states for each bit, the lowest first: a bus with a bit that is neither 0 nor 1 is
   * written bit by bit, the highest first.
   */
  public static written(value: number, bits: number, form: NumberForm = "hex", states?: readonly string[]): string {
    if (!Number.isInteger(value)) {
      return "unknown";
    }
    if (states !== undefined) {
      const said = Levels.stated(value, bits, states);
      const plain = said.every((bit) => bit === "0" || bit === "1");
      const text = said.toReversed().join("");
      return plain && bits > 1 ? Levels.written(Number.parseInt(text, 2), bits, form) : text;
    }
    const near = bits > EXACT ? "≈" : "";
    if (bits <= 1) {
      return String(value);
    }
    const whole = BigInt(value);
    if (form === "hex") {
      const digits = Math.ceil(bits / 4);
      return `${near}0x${whole.toString(16).toUpperCase().padStart(digits, "0")}`;
    }
    if (form === "binary") {
      return `${near}0b${whole.toString(2).padStart(bits, "0")}`;
    }
    const negative = form === "signed" && whole >= 1n << BigInt(bits - 1);
    return `${near}${String(negative ? whole - (1n << BigInt(bits)) : whole)}`;
  }

  /** The state of each bit of `value`, the lowest first, among `states`. */
  public static stated(value: number, bits: number, states: readonly string[]): string[] {
    let left = value;
    return Array.from({ length: bits }, () => {
      const code = left % states.length;
      left = Math.floor(left / states.length);
      return states[code] ?? "?";
    });
  }

  /** How an expression reads the signal `name` of a recorded net, probe or curve. */
  public static read(name: string, { kind, probe }: Pick<Signal, "kind" | "probe">): string {
    return kind === "net" && probe === undefined ? `v(${name})` : name;
  }

  /** The texts of the bits of the signal that `expression` reads, the lowest first: one curve for each. */
  public static taken(expression: string, bits: number): string[] {
    return Array.from({ length: bits }, (_, place) => `bit(${expression}, ${String(place)})`);
  }
}
