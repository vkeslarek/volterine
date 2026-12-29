/** The made types and parts of the wire's tests, and a studio that a hand draws in. */

import type { Backend } from "../../src/model/Backend";
import { Catalog, type CatalogData, type ModuleSpec, type Part, type PortSpec } from "../../src/model/Catalog";
import { Connectivity } from "../../src/model/Connectivity";
import { DesignReader } from "../../src/model/Design";
import type { Point } from "../../src/model/Geometry";
import { Sheet } from "../../src/model/Sheet";
import { States } from "../../src/model/State";
import { Studio } from "../../src/model/Studio";
import { Viewport } from "../../src/model/Viewport";
import { WireTypes, type Converters, type WireType } from "../../src/model/WireTypes";
import { Bench } from "./support";

/** Three made types: one without direction, one with one output to a net and converters, and one with neither. */
export class Made {
  private static type(
    id: string,
    rank: number,
    drivers: "any" | "one",
    nature: string,
    converters: Readonly<Record<string, Converters>> = {},
  ): WireType {
    return {
      id,
      title: id,
      natures: [nature],
      rank,
      joins: [id],
      drivers,
      terminal: "circle",
      line: `wire-${id}`,
      linePercent: 100,
      terminalPixels: 0,
      label: "accent",
      probe: { letter: "X", token: "ana", unit: "", current: drivers === "any" },
      constant: undefined,
      converters,
    };
  }

  private static part(id: string, letter: string, ports: string[]): Part {
    return {
      ...Bench.part("two"),
      id,
      title: id,
      letter,
      symbol: ports.length === 2 ? "two" : "one",
      models: [id],
      ports,
      starts: {},
      common: [],
    };
  }

  private static module(name: string, ports: [string, string, boolean][]): ModuleSpec {
    return { name, params: [], ports: ports.map(([port, nature, gives]): PortSpec => ({ name: port, nature, gives })) };
  }

  public static catalog(): Catalog {
    const modules: [string, string, [string, string, boolean][]][] = [
      [
        "wire",
        "R",
        [
          ["p", "Pin", false],
          ["n", "Pin", false],
        ],
      ],
      ["source", "H", [["q", "Level", true]]],
      ["sink", "K", [["d", "Level", false]]],
      [
        "out",
        "O",
        [
          ["d", "Level", false],
          ["y", "Pin", false],
        ],
      ],
      [
        "out-other",
        "P",
        [
          ["d", "Level", false],
          ["y", "Pin", false],
        ],
      ],
      [
        "in",
        "I",
        [
          ["a", "Pin", false],
          ["d", "Level", true],
        ],
      ],
      ["alien", "A", [["x", "Alien", false]]],
    ];
    const shape = (pins: [number, number][]) => ({
      pins,
      bounds: [-3, -1, 3, 1] as const,
      draw: [],
      repeat: undefined,
    });
    const data: CatalogData = {
      ...Bench.catalog().data,
      parts: modules.map(([name, letter, ports]) =>
        Made.part(
          name,
          letter,
          ports.map(([port]) => port),
        ),
      ),
      symbols: {
        one: shape([[3, 0]]),
        two: shape([
          [-3, 0],
          [3, 0],
        ]),
        ground: shape([[0, 0]]),
      },
      modules: Object.fromEntries(modules.map(([name, , ports]) => [name, Made.module(name, ports)])),
      wireTypes: new WireTypes("plain", [
        Made.type("plain", 2, "any", "Pin"),
        Made.type("made", 0, "one", "Level", { plain: { from: ["out", "out-other"], to: ["in"] } }),
        Made.type("alien", 1, "one", "Alien"),
      ]),
    };
    return new Catalog(data);
  }

  public static laid(...parts: [string, number, number][]): Sheet {
    const catalog = Made.catalog();
    return parts.reduce(
      (sheet, [id, x, y]) => {
        const part = catalog.part(id);
        const edited = part === undefined ? undefined : sheet.place(part, [x, y], { turn: 0, mirror: false });
        if (edited === undefined) {
          throw new Error(`no ${id} is laid`);
        }
        return new Sheet(edited.design, catalog);
      },
      new Sheet(DesignReader.empty(), catalog),
    );
  }

  /** The nets of two terminals or more, each as its ids. */
  public static nets(sheet: Sheet): string[] {
    const nets = Connectivity.of(sheet);
    const found = new Set([...nets.terminalNets().values()]);
    return [...found]
      .map((net) => nets.terminalsOf(net).sort().join(" "))
      .filter((ids) => ids.includes(" "))
      .sort();
  }

  public static at(sheet: Sheet, id: string): Point {
    const found = sheet.terminals().find((terminal) => terminal.id === id);
    if (found === undefined) {
      throw new Error(`no terminal ${id}`);
    }
    return found.at;
  }
}

/** A studio over one tab holding a sheet. */
export class Hand {
  public readonly studio: Studio;

  public constructor(sheet: Sheet, backend: Backend = Hand.backend()) {
    this.studio = new Studio(backend);
    const tab = States.tab("p", sheet.design, new Viewport());
    this.studio.store.set({ catalog: sheet.catalog, tabs: [tab], active: "p" });
  }

  /** A core that is never asked. */
  private static backend(): Backend {
    const asked = (): Promise<never> => Promise.reject(new Error("no core"));
    return { call: asked, bytes: asked, chooseFolder: undefined, guardClosing: () => () => undefined };
  }

  public press(world: Point): void {
    const viewport = this.studio.store.tab()?.viewport ?? new Viewport();
    const screen = viewport.screen(world);
    this.studio.pointing.down({ screen, button: 0, control: false, shift: false });
    this.studio.pointing.up(screen);
  }

  public key(key: string): boolean {
    return this.studio.keyboard.press({ key, control: false, shift: false });
  }

  public get sheet(): Sheet {
    const sheet = this.studio.store.sheet();
    if (sheet === undefined) {
      throw new Error("no sheet");
    }
    return sheet;
  }
}
