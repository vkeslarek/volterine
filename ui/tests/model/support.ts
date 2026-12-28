import { Catalog, type CatalogData, type Part, type SymbolShape } from "../../src/model/Catalog";
import { DesignReader, type Design } from "../../src/model/Design";
import { Sheet } from "../../src/model/Sheet";

/** A small catalog of two-terminal parts and one three-terminal part, enough for the geometry of the model. */
export class Bench {
  private static shape(pins: [number, number][]): SymbolShape {
    return { pins, bounds: [-3, -1, 3, 1], draw: [] };
  }

  private static part(id: string, letter: string, ports: string[], common: string[]): Part {
    return {
      id,
      group: "Test",
      title: id,
      letter,
      symbol: ports.length === 2 ? "two" : "three",
      models: ["Model"],
      ports,
      sets: {},
      starts: {},
      common,
      waveform: undefined,
      waveformStarts: {},
      hasWaveform: false,
    };
  }

  public static catalog(): Catalog {
    const data: CatalogData = {
      groups: ["Test"],
      parts: [Bench.part("two", "R", ["p", "n"], ["r"]), Bench.part("three", "M", ["d", "g", "s"], [])],
      symbols: {
        two: Bench.shape([
          [-3, 0],
          [3, 0],
        ]),
        three: Bench.shape([
          [2, -3],
          [-2, 0],
          [2, 3],
        ]),
      },
      modules: {},
      waveforms: { models: [], starts: {} },
      supplies: [],
      modelStarts: {},
    };
    return new Catalog(data);
  }

  public static sheet(design: Design = DesignReader.empty()): Sheet {
    return new Sheet(design, Bench.catalog());
  }
}
