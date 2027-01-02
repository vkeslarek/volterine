//! The operating point on a drawing: which net and part each value belongs to, when there is none, and that no value is
//! written over anything.

import type { BoardState } from "../../src/model/Board";
import { Results } from "../../src/model/Results";
import { Json } from "../../src/model/Json";
import { States } from "../../src/model/State";
import { Studio } from "../../src/model/Studio";
import { RunWords } from "../../src/model/RunWords";
import { Board } from "../../src/model/Board";
import { describe, expect, it, vi } from "vitest";

import { Connectivity } from "../../src/model/Connectivity";
import { Cover } from "../../src/model/Cover";
import { DesignReader, type Component, type Design } from "../../src/model/Design";
import type { Box, Point, Segment } from "../../src/model/Geometry";
import { DeviceRows } from "../../src/model/DeviceRows";
import { WireLevels } from "../../src/model/WireLevels";
import { Placement } from "../../src/model/Placement";
import { Operating, type OperatingResult } from "../../src/model/Operating";
import { PartText, type Line } from "../../src/model/PartText";
import type { DeviceReadout, Reading, ResultSummary } from "../../src/model/ResultAnswers";
import { Plot } from "../../src/model/Plot";
import type { Sheet } from "../../src/model/Sheet";
import { SheetValues, type SheetValue } from "../../src/model/SheetValues";
import { SourcesAtStart } from "../../src/model/SourcesAtStart";
import { Caption } from "../../src/model/Caption";
import { NetValue } from "../../src/model/NetValue";
import { Readout } from "../../src/model/Readout";
import { Sheet as Drawn } from "../../src/model/Sheet";
import { WireTypes, type WireType } from "../../src/model/WireTypes";
import { Catalog } from "../../src/model/Catalog";
import { Subjects } from "../../src/model/Subjects";
import { Bench as ModelBench } from "./support";

/** Drawings and results of them. */
class Ladder {
  public static part(name: string, at: Point, turn = 0): Component {
    return { id: `id-${name}`, name, part: "two", model: "Model", at, turn, mirror: false, params: {} };
  }

  /** A source standing at the left and `stages` of a resistor lying and a resistor standing to ground. */
  public static of(stages: number): Design {
    const components = [Ladder.part("V1", [0, 6], 1)];
    const wires: Segment[] = [[0, 0, 0, 3]];
    const grounds: Point[] = [[0, 9]];
    for (let stage = 0; stage < stages; stage += 1) {
      const x = stage * 12;
      components.push(Ladder.part(`R${String(2 * stage + 1)}`, [x + 6, 0]));
      components.push(Ladder.part(`R${String(2 * stage + 2)}`, [x + 12, 6], 1));
      wires.push([x, 0, x + 3, 0], [x + 9, 0, x + 12, 0], [x + 12, 0, x + 12, 3]);
      grounds.push([x + 12, 9]);
    }
    return { ...DesignReader.empty(), components, wires, grounds };
  }

  /** The result a run of `design` gives: net `n` in the order they are met reads `n + 1` volts, each part `n` mA. */
  public static result(design: Design, changes: Partial<ResultSummary> = {}): OperatingResult {
    const sheet = ModelBench.sheet(design);
    const nets = Connectivity.of(sheet);
    const lasting = (shown: string): string => {
      const [name = "", port = ""] = shown.split(".");
      return `id-${name}.${port}`;
    };
    const names = [...new Set(nets.terminalNets().values())].filter((net) => !nets.isGround(net));
    const readings = names.map((net, place): Reading => {
      const terminals = nets.terminalsOf(net).map(lasting);
      const unit = "V";
      const name = `n${String(place)}`;
      const signal = { name, unit, kind: "net", terminals, probe: undefined, column: place } as const;
      return { signal: { ...signal, phase: undefined, unwrapped: undefined }, value: place + 1 };
    });
    const grounded = [...nets.terminalNets()].filter(([, net]) => nets.isGround(net)).map(([id]) => lasting(id));
    const currents = new Map(design.components.map((each, place) => [each.id, (place + 1) / 1000]));
    const summary: ResultSummary = {
      analysis: "op",
      run: "1",
      state: "done",
      rows: 1,
      reach: undefined,
      scale: undefined,
      signals: [],
      readings,
      notes: [],
      elapsed: 0,
      stale: false,
      gone: undefined,
      superseded: false,
      table: undefined,
      references: [],
      ...changes,
    };
    return { summary, data: { run: "1", parts: { grounded, currents } } };
  }

  /** The volts of the net of each terminal that has a value. */
  public static volts(design: Design, result: OperatingResult): Record<string, number> {
    const sheet = ModelBench.sheet(design);
    const operating = new Operating(sheet, result);
    const found = [...Connectivity.of(sheet).terminalNets()].flatMap(([id, net]) => {
      const value = operating.voltages.get(net);
      return value === undefined ? [] : [[id, value] as const];
    });
    return Object.fromEntries(found);
  }
}

/** What covers what on a sheet, worked out here apart from the program's own index. */
class Covering {
  private static text({ x, y, anchor, text }: Line): Box {
    const wide = text.length * 0.57;
    const left = x - { start: 0, middle: wide / 2, end: wide }[anchor];
    return [left, y - 0.7, left + wide, y + 0.1];
  }

  private static value({ text, at }: SheetValue): Box {
    const [x, y] = [at?.x ?? 0, at?.y ?? 0];
    return [x, y - 0.6, x + text.length * 0.5, y + 0.1];
  }

  private static meet(one: Box, other: Box): boolean {
    return one[0] < other[2] && other[0] < one[2] && one[1] < other[3] && other[1] < one[3];
  }

  /** The values that lie over a symbol, a text, a wire or another value. */
  public static faults(sheet: Sheet, values: readonly SheetValue[]): string[] {
    const { design, catalog } = sheet;
    const drawn: Box[] = [
      ...design.components.map((component) => catalog.bounds(component)),
      ...design.components.flatMap((component) => {
        const { name, values } = PartText.of(component, catalog);
        return [name, ...values].filter((line) => line.text !== "").map((line) => Covering.text(line));
      }),
      ...design.wires.map(([x1, y1, x2, y2]): Box => {
        return [Math.min(x1, x2) - 0.05, Math.min(y1, y2) - 0.05, Math.max(x1, x2) + 0.05, Math.max(y1, y2) + 0.05];
      }),
      ...design.grounds.map((ground) => sheet.groundExtent(ground)),
      ...design.labels.map((label) => sheet.labelExtent(label)),
    ];
    const placed = values.filter((value) => value.at !== undefined);
    return placed.flatMap((value, place) => {
      const box = Covering.value(value);
      const others = placed.slice(place + 1).map((each) => Covering.value(each));
      return [...drawn, ...others].some((each) => Covering.meet(box, each)) ? [value.key] : [];
    });
  }
}

describe("the values of an operating point belong to nets and parts, not to names", () => {
  const design = Ladder.of(2);
  const result = Ladder.result(design);
  const before = Ladder.volts(design, result);

  it("gives each net but ground one value", () => {
    expect(before).toEqual({ "V1.p": 1, "R1.p": 1, "R1.n": 2, "R2.p": 2, "R3.p": 2, "R3.n": 3, "R4.p": 3 });
  });

  it("keeps them over a rename and a move", () => {
    const components = design.components.map((each) => (each.name === "R1" ? { ...each, name: "Rin" } : each));
    const renamed = { ...design, components };
    expect(Ladder.volts(renamed, result)).toMatchObject({ "Rin.p": 1, "Rin.n": 2 });
    expect(new Operating(ModelBench.sheet(renamed), result).currents.get("id-R1")).toBe(0.002);
  });

  it("gives a net that was cut or joined none, and a new part none", () => {
    const cut = { ...design, wires: design.wires.filter((wire) => wire.join() !== "12,0,12,3") };
    expect(Object.keys(Ladder.volts(cut, result)).sort()).toEqual(["R3.n", "R4.p", "R1.p", "V1.p"].sort());
    const joined = { ...design, wires: [...design.wires, [0, 0, 24, 0] as const] };
    expect(Ladder.volts(joined, result)).toEqual({});
    const added = { ...design, components: [...design.components, Ladder.part("R9", [40, 0])] };
    const operating = new Operating(ModelBench.sheet(added), result);
    expect(operating.currents.has("id-R9")).toBe(false);
    expect(Object.keys(Ladder.volts(added, result))).toEqual(Object.keys(before));
  });

  it("gives the voltage across a part, ground being nought", () => {
    const operating = new Operating(ModelBench.sheet(design), result);
    const [, first, second] = design.components;
    expect(first && operating.across(first)).toBe(-1);
    expect(second && operating.across(second)).toBe(2);
  });

  it("shows none, and says why, when there is no result to show", () => {
    const sheet = ModelBench.sheet(design);
    const said = (changes: Partial<ResultSummary>) => {
      const operating = new Operating(sheet, Ladder.result(design, changes));
      return [operating.voltages.size, operating.currents.size, operating.note];
    };
    expect(said({ superseded: true, stale: true })).toEqual([0, 0, expect.stringContaining("failed")]);
    expect(said({ state: "running" })).toEqual([0, 0, expect.stringContaining("no values yet")]);
    expect(said({ gone: "the operating point's file is damaged" })).toEqual([0, 0, expect.stringContaining("damaged")]);
    expect(new Operating(sheet, { summary: undefined, data: undefined }).note).toContain("No operating point yet");
    const damaged = { ...result, data: { run: "1", gone: "`operating.json` is damaged" } };
    expect(new Operating(sheet, damaged).note).toContain("operating.json");
    expect(said({ stale: true })).toEqual([3, 5, expect.stringContaining("Changed since")]);
  });

  it("writes the way a current goes as an arrow", () => {
    const sheet = ModelBench.sheet(design);
    const [source, lying, standing] = design.components;
    expect(lying && SheetValues.amperes(sheet, lying, 0.0012)).toBe("→ 1.2 mA");
    expect(lying && SheetValues.amperes(sheet, lying, -0.0012)).toBe("← 1.2 mA");
    expect(standing && SheetValues.amperes(sheet, standing, 0.0012)).toBe("↓ 1.2 mA");
    expect(source && SheetValues.amperes(sheet, source, -0.0012)).toBe("↑ 1.2 mA");
    expect(lying && SheetValues.amperes(sheet, lying, 1e-15)).toBe("0 A");
    expect(SheetValues.volts(6.13449)).toBe("6.13 V");
    expect(SheetValues.volts(-1e-12)).toBe("0 V");
  });
});

describe("a value never covers anything", () => {
  it("on a ladder of parts close together, nearly all having a place", () => {
    const design = Ladder.of(20);
    const sheet = ModelBench.sheet(design);
    const { values } = SheetValues.of(sheet, Ladder.result(design), "all");
    expect(values).toHaveLength(21 + 41);
    expect(Covering.faults(sheet, values)).toEqual([]);
    expect(values.filter((value) => value.at === undefined)).toEqual([]);
  });

  it("when wires leave no room, and then it is left out", () => {
    const hemmed = Ladder.of(1);
    const rails: Segment[] = [];
    for (let y = -6; y <= 14; y += 1) {
      rails.push([-6, y, 18, y]);
    }
    const design = { ...hemmed, wires: [...hemmed.wires, ...rails] };
    const sheet = ModelBench.sheet(design);
    const { values } = SheetValues.of(sheet, Ladder.result(design), "all");
    expect(Covering.faults(sheet, values)).toEqual([]);
  });

  it("only voltages when the switch says so, and nothing when it is off", () => {
    const design = Ladder.of(2);
    const sheet = ModelBench.sheet(design);
    const result = Ladder.result(design);
    expect(SheetValues.of(sheet, result, "voltages").values.map((value) => value.measures)).toEqual(
      Array<string>(3).fill("voltage"),
    );
    expect(SheetValues.of(sheet, result, "off")).toEqual({ values: [], stale: false, note: undefined });
  });

  it("with work that grows as the parts do, on 200 of them", () => {
    // What a layout does most, over and over: boxes asked of the catalog and rectangles held against another.
    const bounds = vi.spyOn(Catalog.prototype, "bounds");
    const overlap = vi.spyOn(Cover, "overlap");
    const work = (stages: number) => {
      const design = Ladder.of(stages);
      const result = Ladder.result(design);
      bounds.mockClear();
      overlap.mockClear();
      SheetValues.of(ModelBench.sheet(design), result, "all");
      return bounds.mock.calls.length + overlap.mock.calls.length;
    };
    const [half, whole] = [work(50), work(100)];
    vi.restoreAllMocks();
    console.log(`201 parts laid out with ${String(whole)} looks, 101 with ${String(half)}`);
    expect(half).toBeGreaterThan(100);
    // Twice the parts are about twice the work; were each held against every other, it would be four times.
    expect(whole).toBeLessThan(3 * half);
  });
});

/** A sheet of two parts joined by a bus of 32 bits, with the value of its net. */
class Bus {
  private static readonly type: WireType = {
    ...Bus.row("digital", ""),
    natures: ["Bit<UInt<{width}>>"],
    whole: true,
  };

  public static row(id: string, unit: string): WireType {
    const probe = { letter: "D", token: "d", unit, current: false };
    const drawn = { terminal: "square", line: "d", linePercent: 100, terminalPixels: 0, label: "d" } as const;
    const joined = { rank: 1, joins: [id], drivers: "one", constant: undefined, converters: {} } as const;
    return { id, title: id, natures: [id], ...joined, ...drawn, probe };
  }

  public static sheet(bits = 32): Drawn {
    const { data } = ModelBench.catalog();
    const [two] = data.parts;
    if (two === undefined) {
      throw new Error("the bench has no part");
    }
    const part = { ...two, ports: ["q"], symbol: "one", sizes: { W: { kind: "param", param: "bits" } as const } };
    const port = { name: "q", nature: "Bit<UInt<W>>", gives: false };
    const catalog = new Catalog({
      ...data,
      parts: [{ ...part, starts: { bits: String(bits) } }],
      symbols: { one: { pins: [[2, 0]], bounds: [-2, -1, 2, 1], draw: [], repeat: undefined } },
      modules: { Model: { name: "Model", ports: [port], params: [] } },
      wireTypes: new WireTypes("electrical", [Bus.type]),
    });
    const components = [Ladder.part("A", [0, 0]), Ladder.part("B", [14, 0], 2)];
    return new Drawn({ ...DesignReader.empty(), components, wires: [[2, 0, 12, 0]] }, catalog);
  }
}

describe("the value of a net is written by its type", () => {
  it("has room of its kind kept while it changes in a live run, and a wire not followed is told of", () => {
    const sheet = Bus.sheet();
    const summary = Ladder.result(Ladder.of(1), { analysis: "transient", state: "running" }).summary;
    const about = { probe: undefined, phase: undefined, unwrapped: undefined };
    const named = { ...about, name: "n", label: "n", kind: "net", unit: "", column: 1 } as const;
    const signal = { ...named, terminals: ["id-A.q", "id-B.q"] };
    const moment = summary && { ...summary, readings: [{ signal, value: 5, coded: undefined }] };
    const placed = vi.spyOn(Placement.prototype, "voltage");
    const written = SheetValues.of(sheet, { summary: undefined, data: undefined, moment }, "voltages");
    // Not the room of a voltage, which a narrow place has none of: that of the bus with every bit set.
    expect([written.values.map((each) => each.text), placed.mock.calls.map(([, text]) => text)]).toEqual([
      ["0x00000005"],
      ["0xFFFFFFFF"],
    ]);
    expect(written.note).toBeUndefined();
    vi.restoreAllMocks();
    const unread = summary && { ...summary, readings: [] };
    const one = Bus.sheet(1);
    const told = SheetValues.of(one, { summary: undefined, data: undefined, moment: unread }, "voltages");
    expect(told.note).toBe("0 of 1 digital wires are followed: record all nets to see the rest.");
  });

  it("all of a whole number, in hexadecimal from 8 bits on, and a signal with no unit", () => {
    const logic = { type: Bus.row("digital", ""), width: 1 };
    const bus = { type: { ...logic.type, whole: true }, width: 32 };
    const signal = { type: Bus.row("signal", ""), width: 1 };
    const volts = { type: Bus.row("electrical", "V"), width: 1 };
    expect(NetValue.written({ ...bus, width: 1 }, 1, "sheet", 3)).toBe("1");
    expect(NetValue.written({ ...bus, width: 4 }, 12, "panel")).toBe("12");
    expect(NetValue.written(bus, 3735928559, "sheet", 3)).toBe("0xDEADBEEF");
    expect(NetValue.written(bus, 3735928559, "panel")).toBe("3735928559 (0xDEADBEEF)");
    expect(NetValue.written({ ...bus, width: 16 }, 5, "sheet")).toBe("0x0005");
    expect(NetValue.written(signal, 48879, "sheet", 3)).toBe("48.9 k");
    expect(NetValue.written(volts, 0, "sheet", 3)).toBe("0 V");
  });

  it("on the sheet, clear of the width written on the bus", () => {
    const sheet = Bus.sheet();
    const [mark] = Readout.buses(sheet);
    const signal = { name: "n0", unit: "", kind: "net", terminals: ["id-A.q", "id-B.q"], probe: undefined } as const;
    const reading = { signal: { ...signal, column: 0, phase: undefined, unwrapped: undefined }, value: 3735928559 };
    const result = Ladder.result({ ...DesignReader.empty() }, { readings: [reading] });
    const [value] = SheetValues.of(sheet, result, "voltages").values;
    expect(value?.text).toBe("0xDEADBEEF");
    expect(mark?.width).toBe(32);
    const [left, top, right, bottom] = Readout.busBox(mark ?? { at: [0, 0], width: 1, type: Bus.row("digital", "") });
    const [x, y] = [value?.at?.x ?? 0, value?.at?.y ?? 0];
    expect(x >= right || x + 5.1 <= left || y + 0.18 <= top || y - 0.66 >= bottom).toBe(true);
  });
});

describe("a curve follows its probe when a reading of the file gave the probes new identities", () => {
  const probe = (id: string, name: string) => ({ id, name, measures: "voltage", at: [0, 0] }) as const;
  const design = { ...Ladder.of(1), probes: [probe("same~a", "a"), probe("same~b", "b")] };
  const subjects = new Subjects(ModelBench.sheet(design));
  const curve = (id: string, called: string) => ({ subject: { kind: "probe", id }, called }) as const;

  it("by name, once, with its cursors, and leaves what has no probe of its name", () => {
    const plot = Plot.of([
      { ...curve("old-a", "a"), colour: 0 },
      { ...curve("same~a", "a"), colour: 1 },
      { ...curve("old-gone", "gone"), colour: 2 },
      { ...curve("same~b", "b"), colour: 3 },
    ]);
    const next = Plot.followed({ ...plot, a: { at: 1, curve: curve("old-a", "a") } }, subjects);
    expect(next.curves.map(({ subject, colour }) => [subject, colour])).toEqual([
      [{ kind: "probe", id: "same~a" }, 0],
      [{ kind: "probe", id: "old-gone" }, 2],
      [{ kind: "probe", id: "same~b" }, 3],
    ]);
    expect(next.a?.curve.subject).toEqual({ kind: "probe", id: "same~a" });
    expect(subjects.has(curve("old-gone", "gone"))).toBe(false);
  });
});

describe("turned and flipped parts", () => {
  const turned = (name: string, at: Point, turn: number, mirror: boolean): Component => ({
    ...Ladder.part(name, at, turn),
    mirror,
  });

  it("have the arrow from where the current enters them and their values clear of everything", () => {
    const components = [0, 1, 2, 3].flatMap((turn) => [
      turned(`R${String(turn)}`, [turn * 10, 0], turn, false),
      turned(`M${String(turn)}`, [turn * 10, 12], turn, true),
    ]);
    const design = { ...DesignReader.empty(), components };
    const sheet = ModelBench.sheet(design);
    const arrows = components.map((each) => SheetValues.arrow(sheet, each, 1));
    expect(arrows).toEqual(["→", "←", "↓", "↑", "←", "→", "↑", "↓"]);
    const { values } = SheetValues.of(sheet, Ladder.result(design), "all");
    expect(values.filter((value) => value.measures === "current" && value.at !== undefined)).toHaveLength(8);
    expect(Covering.faults(sheet, values)).toEqual([]);
  });
});

/** A drawing with one source, waveform or not, and its operating point. */
class Sourced {
  public static said(wave: boolean, volts: number, changes: Partial<ResultSummary> = {}) {
    const drawn = Ladder.of(1);
    const components = drawn.components.map((each) => {
      const source = { ...each, part: "source" };
      const sine = { ...source, waveform: { model: "sine", params: {} } };
      return each.name === "V1" ? (wave ? sine : source) : each;
    });
    const design = { ...drawn, components };
    const { summary, data } = Ladder.result(design, changes);
    const readings = summary?.readings.map((each) => ({ ...each, value: volts })) ?? [];
    const solved = { summary: summary === undefined ? undefined : { ...summary, readings }, data };
    const sheet = ModelBench.sheet(design);
    return SourcesAtStart.of(sheet, new Operating(sheet, solved));
  }
}

describe("the sources at t = 0", () => {
  it("says what a source with a waveform gives, and nothing when none has one", () => {
    expect(Sourced.said(false, 2)).toBeUndefined();
    expect(Sourced.said(true, 2)).toEqual({
      line: "Sources are taken at t = 0: V1 2 V",
      whole: "V1 2 V",
      atRest: undefined,
    });
  });

  it("says that the circuit is at rest when every source gives nothing", () => {
    expect(Sourced.said(true, 0)?.atRest).toBe("V1");
  });

  it("says nothing from a result of a drawing that has changed since", () => {
    expect(Sourced.said(true, 0, { stale: true })).toBeUndefined();
    expect(Sourced.said(true, 2, { stale: true })).toBeUndefined();
  });

  it("writes the offset of a sine only when it has one", () => {
    const captions = { sine: ["{vo?:*} +", "{va:*}", "{freq:Hz}"] };
    const part = { ...ModelBench.part("source"), waveform: "sine" };
    const catalog = ModelBench.catalog();
    const read = new Catalog({ ...catalog.data, parts: [part], waveforms: { models: [], starts: {}, captions } });
    const under = (vo: string) => {
      const [component] = Ladder.of(1).components;
      const waveform = { model: "sine", params: { vo, va: "1", freq: "1k" } };
      return component === undefined ? "" : Caption.lines({ ...component, part: "source", waveform }, read).join(" ");
    };
    expect(under("2.5")).toBe("2.5 V + 1 V 1 kHz");
    expect(under("0")).toBe("1 V 1 kHz");
  });
});

describe("the meters and the values of the sheet", () => {
  it("read the result in front of each kind, the newest until another is chosen, and the one in view first", () => {
    const made = (analysis: "op" | "transient", run: string, number: number): ResultSummary => ({
      analysis,
      run,
      number,
      state: "done",
      rows: 1,
      reach: undefined,
      scale: undefined,
      signals: [],
      readings: [],
      notes: [],
      elapsed: 0,
      stale: false,
      gone: undefined,
      superseded: false,
      table: undefined,
      references: [],
    });
    const list = [made("op", "1", 1), made("transient", "2", 1), made("op", "3", 2), made("transient", "4", 2)];
    const read = (front: BoardState["front"], shown: "op" | "transient") => {
      const view = { list, shown, board: { ...Board.of([], "read"), front }, operating: undefined };
      const results = { ...view, live: undefined, instrument: false, held: undefined, tools: {} };
      const { summary, ended } = Results.operatingOf(results);
      return [summary?.run, ended?.run];
    };
    expect(read({}, "op")).toEqual(["3", "4"]);
    expect(read({ op: 1, transient: 1 }, "op")).toEqual(["1", "2"]);
  });
});

describe("the captions of the parts", () => {
  const [standing] = Ladder.of(1).components;
  const component: Component = { ...(standing ?? Ladder.part("V1", [0, 6])), at: [0, 6], turn: 1 };
  const under = (wires: Segment[]) => {
    const design = { ...DesignReader.empty(), components: [component], wires };
    return PartText.placed(ModelBench.sheet(design)).get(component.id);
  };

  it("stand right of an upright part, and left of it when a wire runs where they would be", () => {
    expect(under([])?.name.anchor).toBe("start");
    expect(under([[2, 0, 2, 12]])?.name.anchor).toBe("end");
    expect(under([[2, 0, 2, 12]])?.name.x).toBeLessThan(0);
  });

  it("stay on the right when the left has no room either", () => {
    expect(
      under([
        [2, 0, 2, 12],
        [-2, 0, -2, 12],
      ])?.name.anchor,
    ).toBe("start");
  });
});

describe("the reading of a model's values", () => {
  const readout = (state: DeviceReadout["state"], said?: string): DeviceReadout => {
    return { terminals: [], main: [], region: undefined, all: [], inside: [], state, said };
  };

  it("is told in words while it goes, with a way to stop it", () => {
    const told = { text: "Reading the model: compiling, 12 s", act: "Stop" };
    expect(DeviceRows.reading(readout("fetching", "compiling, 12 s"))).toEqual(told);
  });

  it("can be asked for again after a failure or a stop, and says nothing once done", () => {
    expect(DeviceRows.reading(readout("failed", "no compiler"))?.act).toBe("Try again");
    expect(DeviceRows.reading(readout("stopped"))).toEqual({ text: "Reading stopped.", act: "Try again" });
    expect(DeviceRows.reading(readout("ready"))).toBeUndefined();
  });
});

describe("the values of the moment", () => {
  it("are written at places that stay, and colour the wires of one bit, until the drawing changes", () => {
    const design = Ladder.of(2);
    const sheet = ModelBench.sheet(design);
    const live = Ladder.result(design, { analysis: "transient", state: "running" }).summary;
    const readings = live?.readings ?? [];
    const moment = (volts: number, changes: Partial<ResultSummary> = {}) => {
      const first = readings.map((each, place) => {
        const signal = place === 0 ? { ...each.signal, bits: 1 } : each.signal;
        return { ...each, signal, value: place === 0 ? volts : each.value };
      });
      return live && { ...live, readings: first, ...changes };
    };
    const written = (volts: number) =>
      SheetValues.of(sheet, { summary: undefined, data: undefined, moment: moment(volts) }, "voltages");
    const [before, after] = [written(1), written(0)];
    expect(before.values.map((each) => each.text)).toContain("1 V");
    expect(after.values.map((each) => each.at)).toEqual(before.values.map((each) => each.at));
    expect([after.note, after.stale]).toEqual([undefined, false]);
    const levels = (volts: number, changes: Partial<ResultSummary> = {}) =>
      new Set(WireLevels.of(sheet, moment(volts, changes), new Set()).map((wire) => wire.high));
    expect([levels(1), levels(0), levels(0.5), levels(1, { stale: true })]).toEqual([
      new Set([true]),
      new Set([false]),
      new Set(),
      new Set(),
    ]);
  });

  it("are placed a few at a time on a large drawing that runs", () => {
    const design = Ladder.of(60);
    const sheet = ModelBench.sheet(design);
    const summary = Ladder.result(design, { analysis: "transient", state: "running" }).summary;
    const look = (state: "running" | "done") => {
      const moment = summary && { ...summary, state };
      return SheetValues.of(sheet, { summary: undefined, data: undefined, moment }, "voltages").values;
    };
    const placed = () => look("running").filter((each) => each.at !== undefined).length;
    const [first, second] = [placed(), placed()];
    expect(first).toBe(60);
    expect(second).toBeGreaterThan(first);
    // A view of a corner draws the values it shows and no other.
    const all = look("done");
    const corner = SheetValues.framed(all, [-10, -10, 60, 20]);
    expect(corner.length).toBeGreaterThan(0);
    expect(corner.length).toBeLessThan(all.length / 4);
  });
});

describe("a run that failed before its first row", () => {
  it("says so, and is what is shown when a project is opened if no result is newer", () => {
    const base = Ladder.result(Ladder.of(1), { analysis: "transient", state: "failed", rows: 0 }).summary;
    const failed = base && { ...base, time: 20 };
    expect(failed && RunWords.ending(failed)).toBe("The analysis failed before its first row: nothing came of it.");
    const older: ResultSummary | undefined = failed && { ...failed, state: "done", time: 10 };
    expect([
      Results.failedLast(failed, older ? [older] : []),
      Results.failedLast(older, []),
      Results.failedLast(failed, failed ? [{ ...failed, time: 30 }] : []),
    ]).toEqual([true, false, false]);
  });
});

describe("a project whose only run was a live one that failed", () => {
  it("opens with the area of results open on it", async () => {
    const live = {
      analysis: "transient",
      run: "1",
      time: 20,
      state: "failed",
      rows: 0,
      endless: true,
      signals: [],
      readings: [],
      notes: ["the simulator stopped"],
      references: [],
      elapsed: 1,
      stale: false,
      superseded: false,
    };
    const studio = new Studio({
      call: (name) => Promise.resolve(new Json(name === "results" ? { results: [], live } : null)),
      chooseFolder: undefined,
      bytes: () => Promise.resolve(new Float64Array()),
      guardClosing: () => () => undefined,
    });
    studio.store.set({
      catalog: ModelBench.catalog(),
      tabs: [States.tab("/p", ModelBench.sheet().design)],
      active: "/p",
    });
    expect(studio.store.get().results.open).toBe(false);
    await studio.results.refresh("/p");
    expect([studio.store.get().results.open, studio.store.tab()?.results.instrument]).toEqual([true, true]);
  });
});
