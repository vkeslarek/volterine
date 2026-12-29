/** The text under a part's name. */

import { describe, expect, it } from "vitest";

import { Caption } from "../../src/model/Caption";
import { Catalog } from "../../src/model/Catalog";
import type { Component } from "../../src/model/Design";
import { Geometry } from "../../src/model/Geometry";
import { PartText } from "../../src/model/PartText";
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

  it("a long value written in a body stays inside it however it is turned, clear of the name", () => {
    const holder = new Catalog({
      ...data,
      parts: [{ ...port, caption: [] }],
      symbols: {
        ...data.symbols,
        [port.symbol]: {
          pins: [[3, 0]],
          bounds: [-2, -1.6, 3, 1.6],
          draw: [],
          repeat: undefined,
          holds: { param: "number", frame: [-2, -1.6, 2, 1.6], written: {} },
        },
      },
    });
    const long = "123456.789012345";
    for (const turn of [0, 1, 2, 3]) {
      const turned = { ...placed, turn, params: { number: long } };
      const [west, north, east, south] = holder.bounds(turned);
      const word = holder.symbolOf(turned)?.draw.find((stroke) => stroke.kind === "text");
      const [x, y] = Geometry.placed(word?.kind === "text" ? word.at : [0, 0], turned, turned.at);
      const half = (long.length * 0.55) / 2;
      expect([turn, west <= x - half, x + half <= east, north < y && y < south]).toEqual([turn, true, true, true]);
      const [left, top, right, bottom] = PartText.box(PartText.of(turned, holder).name);
      expect([turn, left >= east || right <= west || top >= south || bottom <= north]).toEqual([turn, true]);
    }
  });
});
