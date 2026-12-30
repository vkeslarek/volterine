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
        if (Quantity.read(text) !== undefined) {
          return Quantity.misfit(text, param.unit);
        }
        return Quantity.meant(text) === undefined
          ? "a number, with a suffix T G M k m u n p f a"
          : `a number: write ${Quantity.meant(text) ?? ""}`;
      case "integer":
        return /^(\d+|0x[\da-fA-F]+|0b[01]+)$/.test(text.trim()) ? undefined : "a whole number, or 0x.. or 0b..";
      case "bits":
        return /^[01]+$/.test(text.trim()) ? undefined : "levels in order, such as 0110";
      case "points":
        return ParamValue.isPoints(text) ? undefined : "pairs of time and value: 0 0, 1u 5";
      case "numbers":
        return ParamValue.isNumbers(text) ? undefined : "numbers, from the highest power: 1m 1";
      case "matrix":
        return ParamValue.isMatrix(text) ? undefined : "rows of numbers: 0 1; 2 3";
      case "words":
        return ParamValue.isNumbers(text) || /^[\s,\da-fA-FxXbB]+$/.test(text) ? undefined : "whole numbers: 0 1 0x2";
      case "signs":
        return /^[+-]+$/.test(text) ? undefined : "a + or a - for each input";
      case "boolean":
      case "choice":
      case "waveform":
      case "text":
      case "unsupported":
        return undefined;
    }
  }

  /** The entry of a choice that leaves the param at its default: "Linear (default)". */
  public static defaultEntry(param: Pick<ParamSpec, "default">): string {
    return param.default === undefined ? "default" : `${ParamValue.named(param.default)} (default)`;
  }

  /** What an empty field of the param shows: its default as it is read, else what stands in for one. */
  public static placeholder(param: Pick<ParamSpec, "default" | "unit" | "required">): string {
    if (param.default === undefined) {
      return param.required ? "required" : "model default";
    }
    const number = Quantity.bare(param.default);
    return number === undefined ? ParamValue.named(param.default) : Quantity.written(number, param.unit);
  }

  /** A written default without the type it is a variant of: the language's `Type::Variant` is never shown. */
  private static named(written: string): string {
    return (written.split("::").at(-1) ?? written).replaceAll('"', "");
  }

  /** Whether `text` is numbers set apart by blanks or commas. */
  private static isNumbers(text: string): boolean {
    const words = text.split(/[\s,]+/).filter((word) => word !== "");
    return words.length > 0 && words.every((word) => Quantity.bare(word) !== undefined);
  }

  /** Whether `text` is rows of numbers set apart by `;`. */
  private static isMatrix(text: string): boolean {
    return text.split(";").every((row) => ParamValue.isNumbers(row));
  }

  /** Whether `text` is `t v, t v, ...`. */
  private static isPoints(text: string): boolean {
    return text.split(",").every((pair) => {
      const numbers = pair.trim().split(/\s+/);
      return numbers.length === 2 && numbers.every((number) => Quantity.bare(number) !== undefined);
    });
  }
}
