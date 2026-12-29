/** The inputs of a sum: its signs, their count, the marks at its pins, and the fields of lists. */

import { describe, expect, it } from "vitest";

import { type ParamSpec } from "../../src/model/Catalog";
import { ParamValue } from "../../src/model/ParamValue";
import { Signs } from "../../src/model/Signs";
import { Sizing } from "../../src/model/Sizing";

/** A param of one kind, enough to check a field. */
class Field {
  public static of(kind: ParamSpec["kind"]): ParamSpec {
    return {
      name: "p",
      title: "p",
      unit: "",
      kind,
      writtenType: "",
      default: undefined,
      condition: undefined,
      description: "",
      required: true,
      variants: [],
    };
  }
}

describe("signs and lists", () => {
  it("turns, adds and drops an input, one terminal to each sign", () => {
    expect(Signs.turned("+-", 0)).toBe("--");
    expect(Signs.longer("+-")).toBe("+-+");
    expect(Signs.shorter("+-+")).toBe("+-");
    expect(Sizing.counted("+-+")).toBe(3);
    expect(Sizing.counted("4")).toBe(4);
    expect(Signs.inputs("+-").map((input) => input.named)).toEqual(["Input 1 is added", "Input 2 is taken away"]);
  });

  it("says what is no list of numbers and no signs", () => {
    expect(ParamValue.fault(Field.of("numbers"), "1m 1, 2")).toBeUndefined();
    expect(ParamValue.fault(Field.of("numbers"), "1 s")).toBeDefined();
    expect(ParamValue.fault(Field.of("signs"), "++-")).toBeUndefined();
    expect(ParamValue.fault(Field.of("signs"), "+x")).toBeDefined();
  });
});
