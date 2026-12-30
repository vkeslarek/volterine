/** The text under a part's name. */

import { describe, expect, it } from "vitest";

import { Caption } from "../../src/model/Caption";
import { Catalog } from "../../src/model/Catalog";
import { DesignReader, type Component } from "../../src/model/Design";
import { Geometry, type Point } from "../../src/model/Geometry";
import { Flags } from "../../src/model/Flags";
import { PartText } from "../../src/model/PartText";
import { Sheet } from "../../src/model/Sheet";
import { Bench, CatalogFiles } from "./support";

describe("captions", () => {
  const pair = (x: unknown, y: unknown): Point => [Number(x), Number(y)];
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

  it("no name, value or word of a symbol stands on a pin of any part, in any turn", () => {
    const { parts, symbols } = CatalogFiles.read();
    const covered: string[] = [];
    for (const part of parts) {
      const written = symbols[part.symbol];
      if (written === undefined) {
        throw new Error(`no symbol ${part.symbol}`);
      }
      const [left = 0, top = 0, width = 0, height = 0] = written.box;
      const bounds = [left, top, left + width, top + height] as const;
      const pins = written.pins.map(([x = 0, y = 0]): Point => [x, y]);
      const words = written.draw.flatMap(([kind, x, y, text]) =>
        kind === "text" ? [{ kind, at: pair(x, y), text: String(text) }] : [],
      );
      const drawn = new Catalog({
        ...data,
        parts: [{ ...port, caption: ["{number:}"] }],
        symbols: { [port.symbol]: { pins, bounds, draw: [], repeat: undefined } },
      });
      for (const [turn, mirror] of [0, 1, 2, 3].flatMap((turn) => [[turn, false] as const, [turn, true] as const])) {
        const component = { ...placed, name: "U12", turn, mirror, params: { number: "4.7 k" } };
        const taken = PartText.pins([component], drawn);
        const { name, values } = PartText.of(component, drawn);
        const said = words.map(({ at, text }) => {
          const [x, y] = Geometry.placed(at, component, component.at);
          const half = (text.length * 0.45) / 2;
          return { text, box: [x - half, y - 0.35, x + half, y + 0.35] as const };
        });
        const lines = [name, ...values].map((line) => ({ text: line.text, box: PartText.box(line) }));
        for (const { text, box } of [...lines, ...said]) {
          if (!taken.free(box)) {
            covered.push(`${part.id} ${String(turn)}${mirror ? "m" : ""}: ${text}`);
          }
        }
      }
    }
    expect(covered).toEqual([]);
  });

  it("a mark goes round the body of its part and what is written beside it", () => {
    const sheet = new Sheet({ ...DesignReader.empty(), components: [placed] }, catalog);
    const [left, top, right, bottom] = Flags.frame(sheet, placed);
    const lines = PartText.placed(sheet).get(placed.id);
    for (const box of [
      catalog.bounds(placed),
      ...[lines?.name, ...(lines?.values ?? [])].flatMap((line) =>
        line === undefined || line.text === "" ? [] : [PartText.box(line)],
      ),
    ]) {
      expect([box[0] - left > 0.39, box[1] - top > 0.39, right - box[2] > 0.39, bottom - box[3] > 0.39]).toEqual([
        true,
        true,
        true,
        true,
      ]);
    }
  });

  it("parts side by side write clear of one another, and a name clear of a ground put on it", () => {
    const design = DesignReader.empty();
    const near = [placed, { ...placed, id: "c2", name: "P2", at: [0, 4] as const }];
    const met = (components: readonly Component[], grounds: readonly Point[]) => {
      const sheet = new Sheet({ ...design, components, grounds }, catalog);
      const boxes = [...PartText.placed(sheet).values()].flatMap(({ name, values }) =>
        [name, ...values].map((line) => PartText.box(line)),
      );
      const all = [...boxes, ...grounds.map((ground) => sheet.groundExtent(ground))];
      const crossed = all.flatMap(([left, top, right, bottom], place) =>
        all
          .slice(place + 1)
          .filter((other) => left < other[2] && right > other[0] && top < other[3] && bottom > other[1]),
      );
      return crossed.length;
    };
    const { name } = PartText.of(placed, catalog);
    expect([met(near, []), met([placed], [[Math.round(name.x), Math.round(name.y)]])]).toEqual([0, 0]);
  });

  it("the words on a pin are those the symbol shows at it", () => {
    const { symbols } = CatalogFiles.read();
    const shown = (id: string, pin: number) => {
      const written = symbols[id];
      const [left = 0, top = 0, width = 0, height = 0] = written?.box ?? [];
      const words = (written?.draw ?? []).map(([kind, x, y, text]) => ({
        kind: String(kind),
        at: pair(x, y),
        text: String(text),
      }));
      const [x = 0, y = 0] = written?.pins[pin] ?? [];
      return Geometry.said(words, [x, y], [left, top, left + width, top + height]);
    };
    expect([shown("duty-meter", 0), shown("edge-counter", 0), shown("stop-run", 0)]).toEqual(["in", "in", "in"]);
    // A sign in the middle of a body is of the whole part, not of a pin.
    expect([shown("gain", 0), shown("sum", 2), shown("signal-selector", 2)]).toEqual([undefined, undefined, undefined]);
  });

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
