//! What the panel and the plots show: params by their titles.

import { describe, expect, it } from "vitest";

import type { ModuleSpec, ParamSpec } from "../../src/model/Catalog";
import { ParamList } from "../../src/model/ParamList";
import { Bench } from "./support";

/** Params for the tests. */
class Params {
  /** A numeric param with a title. */
  public static of(name: string, title: string, unit: string): ParamSpec {
    const rest = { writtenType: "Real", default: undefined, condition: undefined, description: "", required: false };
    return { name, title, unit, kind: "real", variants: [], ...rest };
  }
}

describe("the panel", () => {
  const offset = Params.of("vo", "Offset", "V or A");
  const module: ModuleSpec = { name: "Wave", ports: [], params: [offset, Params.of("vto", "Threshold voltage", "V")] };

  it("labels a param by title and unit, with the simulator's name beside", () => {
    const [first] = ParamList.all(module, "A").common;
    expect(first === undefined ? "" : ParamList.label(first)).toBe("Offset (A)");
    expect(first === undefined ? "" : ParamList.code(first)).toBe("vo");
    expect(ParamList.code(Params.of("xq", "xq", ""))).toBeUndefined();
  });

  it("finds a param by its title and by its name", () => {
    const list = ParamList.of(module, { ...Bench.part("two"), common: [], sets: {} });
    expect(list.found("thresh").map((each) => each.name)).toEqual(["vto"]);
    expect(list.found("vto").map((each) => each.name)).toEqual(["vto"]);
  });
});
