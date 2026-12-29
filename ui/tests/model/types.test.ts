/** The types of nets while drawing: joins refused, the loose wire, terminals added and taken, and a part offered. */

import { describe, expect, it } from "vitest";

import { Catalog, type CatalogData, type ModuleSpec, type Part, type PortSpec } from "../../src/model/Catalog";
import { DesignReader, type Design } from "../../src/model/Design";
import { Joining } from "../../src/model/Joining";
import { NetTypes } from "../../src/model/NetTypes";
import { Offering } from "../../src/model/Offering";
import { OpenPins } from "../../src/model/OpenPins";
import { Screen } from "../../src/model/Screen";
import { Gestures } from "../../src/model/Gesture";
import { Resizing } from "../../src/model/Resizing";
import { Sheet } from "../../src/model/Sheet";
import { WireTypes, type WireType } from "../../src/model/WireTypes";

/** A catalog of an electrical part, and of parts whose terminals carry a made type with a direction. */
class Logic {
  private static type(id: string, rank: number, drivers: "any" | "one", nature: string): WireType {
    return {
      id,
      title: id,
      natures: [nature],
      rank,
      joins: [id],
      drivers,
      terminal: drivers === "any" ? "circle" : "square",
      line: `wire-${id}`,
      linePercent: 100,
      terminalPixels: 0,
      label: "accent",
      probe: { letter: "X", token: "ana", unit: "", current: drivers === "any" },
      constant: drivers === "one" ? "source" : undefined,
      converters: drivers === "one" ? { plain: { from: ["bridge"], to: ["bridge"] } } : {},
    };
  }

  private static part(id: string, letter: string, ports: string[], repeats: Part["repeats"]): Part {
    return {
      id,
      group: "Test",
      title: id,
      letter,
      symbol: id,
      models: [id],
      ports,
      sets: {},
      repeats,
      numbered: undefined,
      stacked: false,
      help: undefined,
      starts: repeats === undefined ? {} : { [repeats.param]: "2" },
      common: [],
      waveform: undefined,
      waveformStarts: {},
      caption: [],
      hasWaveform: false,
      constant: false,
      turn: 0,
      signal: undefined,
    };
  }

  private static module(name: string, ports: [string, string, boolean][]): ModuleSpec {
    return { name, params: [], ports: ports.map(([port, nature, gives]): PortSpec => ({ name: port, nature, gives })) };
  }

  public static catalog(): Catalog {
    const repeats = { array: "a", param: "inputs", title: "Inputs", least: 2, most: 4 };
    const pins = (...at: [number, number][]) => ({
      pins: at,
      bounds: [-3, -1, 3, 1] as const,
      draw: [],
      repeat: undefined,
    });
    const data: CatalogData = {
      groups: ["Test"],
      parts: [
        Logic.part("wire", "R", ["p", "n"], undefined),
        Logic.part("source", "H", ["q"], undefined),
        Logic.part("gate", "U", ["a", "y"], repeats),
      ],
      symbols: {
        wire: pins([-3, 0], [3, 0]),
        source: pins([3, 0]),
        gate: { ...pins([-3, 0], [3, 0]), repeat: { to: -2 } },
      },
      modules: {
        wire: Logic.module("wire", [
          ["p", "Pin", false],
          ["n", "Pin", false],
        ]),
        source: Logic.module("source", [["q", "Level", true]]),
        gate: Logic.module("gate", [
          ["a", "Level", false],
          ["y", "Level", true],
        ]),
      },
      waveforms: { models: [], starts: {}, captions: {} },
      supplies: [],
      modelStarts: {},
      wireTypes: new WireTypes("plain", [Logic.type("plain", 2, "any", "Pin"), Logic.type("made", 0, "one", "Level")]),
      keptNames: { words: [], everywhere: [], parts: [] },
    };
    return new Catalog(data);
  }

  public static sheet(design: Design = DesignReader.empty()): Sheet {
    return new Sheet(design, Logic.catalog());
  }

  /** A sheet with these parts, each with its id and middle. */
  public static laid(...parts: [string, number, number][]): Sheet {
    return parts.reduce((sheet, [id, x, y]) => {
      const part = sheet.catalog.part(id);
      const edited = part === undefined ? undefined : sheet.place(part, [x, y], { turn: 0, mirror: false });
      if (edited === undefined) {
        throw new Error(`no ${id} is laid`);
      }
      return new Sheet(edited.design, sheet.catalog);
    }, Logic.sheet());
  }

  public static wired(sheet: Sheet, wire: [number, number, number, number]): Sheet {
    return new Sheet(sheet.wired([wire]), sheet.catalog);
  }
}

describe("the types of nets", () => {
  it("a wire has the type of what it reaches, and none when it reaches nothing", () => {
    const sheet = Logic.wired(Logic.laid(["source", 0, 0]), [3, 0, 8, 0]);
    const loose = Logic.wired(sheet, [0, 9, 5, 9]);
    expect(NetTypes.of(loose).ofWire([3, 0, 8, 0])?.id).toBe("made");
    expect(NetTypes.of(loose).ofWire([0, 9, 5, 9])).toBeUndefined();
  });

  it("refuses a wire between types that do not join, with what would join them", () => {
    const before = Logic.laid(["source", 0, 0], ["wire", 20, 0]);
    const after = Logic.wired(before, [3, 0, 17, 0]);
    expect(Joining.refusal(before, after)).toBe(
      "`H1.q` is a made output and `R1.p` is plain: a wire cannot join them.",
    );
    expect(Joining.refusal(after, after)).toBeUndefined();
  });

  it("names the ground laid on a wire, not a part that another ground joins to it, and takes it off an output", () => {
    const parts = Logic.laid(["source", 0, 0], ["wire", 20, 0]);
    const elsewhere = new Sheet(parts.grounded([23, 0]).design, parts.catalog);
    const before = Logic.wired(elsewhere, [3, 0, 8, 0]);
    const after = new Sheet(before.grounded([8, 0]).design, before.catalog);
    expect(Joining.refusal(before, after)).toBe(
      "`H1.q` is a made output and a ground symbol is plain: a wire cannot join them; take the ground symbol away.",
    );
  });

  it("never refuses a name: a label on two types is a fault the core flags", () => {
    const before = Logic.laid(["source", 0, 0], ["wire", 20, 0]);
    const named = before.labelled([3, 0], "x").design;
    const both = new Sheet(named, before.catalog).labelled([17, 0], "x").design;
    expect(Joining.refusal(before, new Sheet(both, before.catalog))).toBeUndefined();
  });

  it("adds terminals without moving those there, and keeps a connected one", () => {
    const sheet = Logic.laid(["gate", 10, 0]);
    const [gate] = sheet.design.components;
    if (gate === undefined) {
      throw new Error("no gate");
    }
    const places = (each: Sheet) => each.terminals().map((terminal) => [terminal.id, ...terminal.at]);
    const three = Resizing.resized(sheet, gate, "3");
    if ("fault" in three) {
      throw new Error(three.fault);
    }
    const wider = new Sheet(three.design, sheet.catalog);
    expect(places(wider)).toEqual(expect.arrayContaining(places(sheet)));
    expect(places(wider)).toContainEqual(["U1.a[2]", 7, -3]);
    const wired = Logic.wired(wider, [2, -3, 7, -3]);
    const [placed] = wired.design.components;
    expect(placed === undefined ? undefined : Resizing.resized(wired, placed, "2")).toEqual({
      fault: "`U1.a[2]` is connected: remove what is on it first.",
    });
    expect(Resizing.resized(sheet, gate, "9")).toEqual({ fault: "Inputs goes from 2 to 4." });
  });

  it("an open pin says whether it takes or gives, by its type, until a wire joins it", () => {
    const sheet = Logic.laid(["gate", 10, 0], ["wire", 30, 0]);
    const marks = OpenPins.of(sheet).map((pin) => (pin.form === "dot" ? "dot" : `${pin.form} ${String(pin.pointing)}`));
    // An input points into its part and an output away from it, here both to the right.
    expect(marks).toEqual(["in 0", "in 0", "out 0", "dot", "dot"]);
    expect(OpenPins.of(sheet).map((pin) => pin.words)).toEqual([
      "a[0]: made, input",
      "a[1]: made, input",
      "y: made, output",
      "p: plain",
      "n: plain",
    ]);
    // Turned and flipped, the arrowhead turns with its side of the part.
    const [gate] = sheet.design.components;
    const turned = new Sheet(
      { ...sheet.design, components: gate === undefined ? [] : [{ ...gate, turn: 1, mirror: true }] },
      sheet.catalog,
    );
    expect(OpenPins.of(turned).map((pin) => pin.pointing)).toEqual([270, 270, 270]);
    // A wire takes the mark away, and taken off brings it back; a problem at a pin stresses its mark.
    const y = sheet.terminals().find((terminal) => terminal.id === "U1.y")?.at ?? [0, 0];
    const wired = Logic.wired(sheet, [y[0], y[1], y[0] + 4, y[1]]);
    expect(OpenPins.of(wired).map((pin) => pin.id)).not.toContain("U1.y");
    expect(OpenPins.of(new Sheet(sheet.design, sheet.catalog)).map((pin) => pin.id)).toContain("U1.y");
    const issue = { message: "open", element: "U1", at: y, parts: [], wires: [], detail: undefined, offer: undefined };
    expect(
      OpenPins.of(sheet, [issue])
        .filter((pin) => pin.faulty)
        .map((pin) => pin.id),
    ).toEqual(["U1.y"]);
  });

  it("a label alone or a probe wires no pin, and a move changes the marks of what it moved", () => {
    const sheet = Logic.laid(["gate", 10, 0], ["source", 30, 0]);
    const at = (each: Sheet, id: string) => each.terminals().find((terminal) => terminal.id === id)?.at ?? [0, 0];
    const open = (each: Sheet) => OpenPins.of(each).map((pin) => pin.id);
    const named = (each: Sheet, id: string) => new Sheet(each.labelled(at(each, id), "x").design, each.catalog);
    const alone = named(sheet, "U1.y");
    const probed = new Sheet(
      { ...alone.design, probes: [{ id: "p1", name: "p1", measures: "voltage", at: at(alone, "H1.q") }] },
      sheet.catalog,
    );
    expect(open(probed)).toEqual(["U1.a[0]", "U1.a[1]", "U1.y", "H1.q"]);
    // The same name on another pin joins the two.
    expect(open(named(alone, "H1.q"))).toEqual(["U1.a[0]", "U1.a[1]"]);
    const [gate, source] = sheet.design.components;
    const moved = new Sheet(
      {
        ...sheet.design,
        components: gate === undefined || source === undefined ? [] : [gate, { ...source, at: [30, 5] }],
      },
      sheet.catalog,
    );
    const [before, after] = [OpenPins.states(sheet), OpenPins.states(moved)];
    const changed = moved.design.components.filter(
      (each) => !sheet.design.components.includes(each) || before.get(each.id) !== after.get(each.id),
    );
    expect(changed.map((each) => each.name)).toEqual(["H1"]);
    // And the pointer keeps one look while a part is in hand, so that the sheet is not styled anew at each pin.
    const press = { screen: [0, 0], world: [0, 0] } as const;
    expect(Screen.cursor("select", { kind: "move", ...Gestures.pressed(press) }, true)).toBe("select");
  });

  it("places the part a fault offers with its output on the terminal named", () => {
    const sheet = Logic.laid(["gate", 20, 0]);
    const edited = Offering.placed(sheet, { part: "source", terminal: "U1.a[0]" });
    if (edited === undefined) {
      throw new Error("nothing was placed");
    }
    const after = new Sheet(edited.design, sheet.catalog);
    const net = new Set(["H1.q", "U1.a[0]"]);
    expect(Joining.refusal(sheet, after)).toBeUndefined();
    expect(Resizing.keeps(sheet, after, [...net])).toBe(true);
    expect(NetTypes.of(after).clashes()).toEqual([]);
    expect(edited.design.wires.length).toBeGreaterThan(0);
  });
});
