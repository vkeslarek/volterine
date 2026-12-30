//! The words the page writes itself: sentences of the core, counts, and what an untouched field says.

import { describe, expect, it } from "vitest";

import { Count } from "../../src/model/Count";
import { ParamValue } from "../../src/model/ParamValue";
import { Sentence } from "../../src/model/Sentence";

describe("the words of the page", () => {
  it("set what a sentence writes between backticks as code, and drop the ticks where only text stands", () => {
    const said = "`R1.p` is a net: write `v(R1.p)`";
    expect(Sentence.stretches(said).map((each) => [each.text, each.code])).toEqual([
      ["R1.p", true],
      [" is a net: write ", false],
      ["v(R1.p)", true],
    ]);
    expect(Sentence.bare(said)).toBe("R1.p is a net: write v(R1.p)");
    expect(Sentence.bare("a lone ` stays")).toBe("a lone ` stays");
  });

  it("set apart the first mention of each part a fault names, and write after it those it does not mention", () => {
    const named = Sentence.named("V1 and V10: `V1.p` is shorted", ["V1", "V4"]);
    expect(named.filter((each) => each.name).map((each) => each.text)).toEqual(["V1", "V4"]);
    expect(named.map((each) => each.text).join("")).toBe("V1 and V10: V1.p is shorted V4");
  });

  it("count in the singular for one", () => {
    expect([1, 2, 0].map((count) => Count.of(count, "row"))).toEqual(["1 row", "2 rows", "0 rows"]);
  });

  it("name the default of a choice and of an empty field, and never a type", () => {
    expect(ParamValue.defaultEntry({ default: "TimeBetween::Linear" })).toBe("Linear (default)");
    expect(ParamValue.defaultEntry({ default: undefined })).toBe("default");
    const placeholder = (written: string | undefined, required = false) =>
      ParamValue.placeholder({ default: written, unit: "Ω", required });
    expect([placeholder("1e3"), placeholder(undefined), placeholder(undefined, true)]).toEqual([
      "1 kΩ",
      "model default",
      "required",
    ]);
  });
});
