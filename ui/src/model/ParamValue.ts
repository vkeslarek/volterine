/** Whether the text of a field is a value of its param. */

import type { ParamSpec } from "./Catalog";
import { Quantity } from "./Quantity";

/** The check of a field, the same the generator makes. */
export class ParamValue {
  /** What is wrong with `text` as the value of `param`; nothing when it is fine. */
  public static fault(param: ParamSpec, text: string): string | undefined {
    if (text.trim() === "") {
      return param.required ? "required" : undefined;
    }
    switch (param.kind) {
      case "real":
        return Quantity.read(text) === undefined ? "a number, with a suffix T G M k m u n p f a" : undefined;
      case "integer":
        return /^\d+$/.test(text.trim()) ? undefined : "a whole number";
      case "points":
        return ParamValue.isPoints(text) ? undefined : "pairs of time and value: 0 0, 1u 5";
      case "numbers":
        return ParamValue.isNumbers(text) ? undefined : "numbers, from the highest power: 1m 1";
      case "signs":
        return /^[+-]+$/.test(text) ? undefined : "a + or a - for each input";
      case "boolean":
      case "choice":
      case "waveform":
      case "unsupported":
        return undefined;
    }
  }

  /** Whether `text` is numbers set apart by blanks or commas. */
  private static isNumbers(text: string): boolean {
    const words = text.split(/[\s,]+/).filter((word) => word !== "");
    return words.length > 0 && words.every((word) => Quantity.read(word) !== undefined);
  }

  /** Whether `text` is `t v, t v, ...`. */
  private static isPoints(text: string): boolean {
    return text.split(",").every((pair) => {
      const numbers = pair.trim().split(/\s+/);
      return numbers.length === 2 && numbers.every((number) => Quantity.read(number) !== undefined);
    });
  }
}
