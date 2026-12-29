/** The text under a part's name. */

import { describe, expect, it } from "vitest";

import { Caption } from "../../src/model/Caption";
import { Catalog } from "../../src/model/Catalog";
import type { Component } from "../../src/model/Design";
import { Bench } from "./support";

describe("captions", () => {
  const data = Bench.catalog().data;
  const [two] = data.parts;
  if (two === undefined) {
    throw new Error("the bench has no part");
  }
  const port = { ...two, id: "port", models: ["Port"], numbered: "number", hasWaveform: true, signal: "V" };
  const catalog = new Catalog({
    ...data,
    parts: [{ ...port, caption: ["#{number:}", "{impedance:Ω}"] }],
    waveforms: { ...data.waveforms, captions: { sine: ["{va:*}", "{freq:Hz}"] } },
  });
  const placed: Component = {
    id: "c1",
    name: "P1",
    part: "port",
    model: "Port",
    at: [0, 0],
    turn: 0,
    mirror: false,
    params: { number: "2", impedance: "50" },
  };

  it("a port keeps its number under a waveform", () => {
    expect(Caption.lines(placed, catalog)).toEqual(["#2 50 Ω"]);
    const driven = { ...placed, waveform: { model: "sine", params: { va: "1", freq: "1k" } } };
    expect(Caption.lines(driven, catalog)).toEqual(["#2 1 V 1 kHz"]);
  });
});
