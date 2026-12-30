import { Sessions } from "../../src/model/Session";
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { Fragment } from "../../src/model/Clipboard";
import { DesignReader } from "../../src/model/Design";
import { Geometry, type Point } from "../../src/model/Geometry";
import { History } from "../../src/model/History";
import { Installation } from "../../src/model/Installation";
import { Json } from "../../src/model/Json";
import { Keys } from "../../src/model/Keys";
import { Moving, Transforms } from "../../src/model/Moving";
import { NetValue } from "../../src/model/NetValue";
import { Caption } from "../../src/model/Caption";
import { Quantity } from "../../src/model/Quantity";
import { ReadingsOrder } from "../../src/model/ReadingsOrder";
import { Recovery } from "../../src/model/Recovery";
import { Sheet } from "../../src/model/Sheet";
import { Studio } from "../../src/model/Studio";
import { States } from "../../src/model/State";
import { Viewport } from "../../src/model/Viewport";
import { WireSet } from "../../src/model/Wires";
import { Bench } from "./support";

describe("the model", () => {
  const catalog = Bench.catalog();
  const two = catalog.data.parts[0];
  const three = catalog.data.parts[1];
  if (two === undefined || three === undefined) {
    throw new Error("the bench has two parts");
  }

  it("a quarter turn is clockwise and names take the lowest free number", () => {
    expect(Geometry.turned([1, 0], 1)).toEqual([0, 1]);
    expect(Geometry.placed([-3, 0], { turn: 1, mirror: false }, [10, 10])).toEqual([10, 7]);
    const first = Bench.laid(Bench.sheet().design, two.id, [0, 0]);
    const second = Bench.laid(first, two.id, [0, 4]);
    expect(second.components.map((each) => each.name)).toEqual(["R1", "R2"]);
    const without = Bench.sheet(second).removed(new Set(["component:R1"]));
    expect(Bench.laid(without, two.id, [0, 8]).components.at(-1)?.name).toBe("R1");
  });

  it("every point snaps to the grid at any zoom", () => {
    const screens: Point[] = [
      [0, 0],
      [101.7, 333.3],
      [999, 2],
    ];
    for (const zoom of [0.2, 0.73, 1, 1.6, 3.3, 5]) {
      const view = new Viewport(zoom, 17.3, -41.9);
      for (const screen of screens) {
        const grid = view.grid(screen);
        expect(grid.every((value) => Number.isInteger(value))).toBe(true);
        const back = view.screen(grid);
        expect(Math.abs(back[0] - screen[0])).toBeLessThanOrEqual(view.scale() / 2 + 1e-9);
      }
    }
  });

  it("zoom keeps the point under the cursor", () => {
    let view = new Viewport(1, 100, 50);
    const cursor: Point = [420, 310];
    const under = view.world(cursor);
    for (const factor of [1.3, 1.3, 0.5, 10, 0.001, 2]) {
      view = view.zoomedAt(cursor, factor);
      expect(view.world(cursor)[0]).toBeCloseTo(under[0], 9);
      expect(view.world(cursor)[1]).toBeCloseTo(under[1], 9);
      expect(view.zoom).toBeGreaterThanOrEqual(0.2);
      expect(view.zoom).toBeLessThanOrEqual(5);
    }
  });

  it("wires follow a moved part and stay straight", () => {
    const placed = Bench.laid(Bench.sheet().design, two.id, [0, 0]);
    const wired = Bench.sheet(placed).wired([[3, 0, 9, 0]]);
    const moved = new Moving(Bench.sheet(wired), new Set(["component:R1"]), Transforms.shift([0, 4])).apply();
    expect(moved?.design.components[0]?.at).toEqual([0, 4]);
    expect(moved?.design.wires.every((wire) => wire[0] === wire[2] || wire[1] === wire[3])).toBe(true);
    const ends = moved?.design.wires.flatMap((wire) => Geometry.ends(wire).map((end) => Geometry.key(end)));
    expect(ends).toContain("3,4");
    // The far end holds nothing: the piece slides whole.
    expect(ends).toContain("9,4");
    const turned = new Moving(Bench.sheet(wired), new Set(["component:R1"]), Transforms.turn([0, 0])).apply();
    expect(turned?.design.wires.every((wire) => wire[0] === wire[2] || wire[1] === wire[3])).toBe(true);
  });

  it("a two-terminal part laid on a wire takes the place of the piece between its terminals", () => {
    const wired = Bench.sheet().wired([[-8, 0, 8, 0]]);
    const placed = Bench.laid(wired, two.id, [0, 0]);
    expect(placed.wires).toEqual([
      [-8, 0, -3, 0],
      [3, 0, 8, 0],
    ]);
  });

  it("crossing wires stay apart and an end on a wire joins it", () => {
    const crossed = WireSet.normal(
      [
        [-4, 0, 4, 0],
        [0, -4, 0, 4],
      ],
      [],
    );
    expect(crossed).toHaveLength(2);
    expect(WireSet.crossings(crossed)).toEqual([[0, 0]]);
    const level: [number, number, number, number] = [-4, 0, 4, 0];
    expect(WireSet.stroke(level, [[0, 0]])).toContain("A0.4 0.4");
    const joined = WireSet.normal(
      [
        [-4, 0, 4, 0],
        [0, 0, 0, 4],
      ],
      [],
    );
    expect(joined).toHaveLength(3);
    expect(WireSet.crossings(joined)).toEqual([]);
    expect(WireSet.dots(joined, [])).toEqual([[0, 0]]);
  });

  it("a hundred changes are undone and redone", () => {
    const studio = new Studio({
      call: () => Promise.reject(new Error("unused")),
      chooseFolder: undefined,
      bytes: () => Promise.resolve(new Float64Array()),
      guardClosing: () => () => undefined,
    });
    const empty = Bench.sheet().design;
    studio.store.set({ catalog, tabs: [States.tab("/p", empty)], active: "/p" });
    for (let count = 0; count < 100; count += 1) {
      studio.editing.apply(studio.store.sheet()?.grounded([count, 0]));
    }
    for (let count = 0; count < 100; count += 1) {
      studio.editing.undo();
    }
    expect(studio.store.tab()?.design.grounds).toHaveLength(0);
    for (let count = 0; count < 100; count += 1) {
      studio.editing.redo();
    }
    expect(studio.store.tab()?.design.grounds).toHaveLength(100);
    expect(History.empty().canUndo()).toBe(false);
  });

  it("a route turns at a click and ends on a wire", () => {
    expect(Bench.sheet().route([0, 0], [4, 3], false)).toEqual([
      [0, 0, 4, 0],
      [4, 0, 4, 3],
    ]);
    expect(Bench.sheet().route([0, 0], [4, 3], true)).toEqual([
      [0, 0, 0, 3],
      [0, 3, 4, 3],
    ]);
    const studio = new Studio({
      call: () => Promise.reject(new Error("unused")),
      chooseFolder: undefined,
      bytes: () => Promise.resolve(new Float64Array()),
      guardClosing: () => () => undefined,
    });
    const design = Bench.sheet().wired([[10, -5, 10, 5]]);
    studio.store.set({ catalog, tabs: [States.tab("/p", design, new Viewport(1, 0, 0))], active: "/p" });
    studio.store.set({ tool: { kind: "wire", swapped: false } });
    const press = (screen: Point) => {
      studio.pointing.down({ screen, button: 0, control: false, shift: false });
      studio.pointing.up(screen);
    };
    press([0, 0]);
    press([50, 20]);
    expect(studio.store.get().tool).toMatchObject({ kind: "wire", from: [5, 2] });
    press([100, 20]);
    expect(studio.store.get().tool).toEqual({ kind: "wire", swapped: false });
  });

  it("a wire ends on a ground", () => {
    const sheet = Bench.sheet(Bench.sheet().grounded([4, 4]).design);
    expect(sheet.isJoint([4, 4])).toBe(true);
    expect(sheet.connectorAt([4.3, 4], 0.5, true)).toEqual([4, 4]);
    // With the select tool the ground is taken itself and starts no wire.
    expect(sheet.connectorAt([4.3, 4])).toBeUndefined();
  });

  it("a pasted part takes a new name and its probe follows", () => {
    const placed = Bench.laid(Bench.sheet().design, three.id, [0, 0]);
    const probed = Bench.sheet(placed).probed([-2, 0])?.design ?? placed;
    const sheet = Bench.sheet(probed);
    const chosen = probed.components.map((each) => Keys.component(each));
    const fragment = Fragment.copy(sheet, new Set(chosen));
    const pasted = fragment?.paste(sheet, [20, 20]).design;
    expect(pasted?.components.map((each) => each.name)).toEqual(["M1", "M2"]);
    expect(pasted?.probes.map((each) => each.terminal)).toEqual(["M1.g", "M2.g"]);
    expect(new Sheet(pasted ?? probed, catalog).terminals()).toHaveLength(6);
  });

  it("the example design is read and written back equal", () => {
    const file = new URL("../../../crates/core/tests/designs/low_pass.json", import.meta.url);
    const text: unknown = JSON.parse(readFileSync(file, "utf8"));
    expect(DesignReader.read(new Json(text))).toEqual(text);
  });

  it("values are numbers with a suffix of MSL", () => {
    expect(Quantity.read("10k")).toBe(10000);
    expect(Quantity.read("2.2u")).toBeCloseTo(2.2e-6, 12);
    expect(Quantity.read("1e-3")).toBe(0.001);
    // The rows of the core's own test of its reader.
    const spelled = ["1k5", "1meg", "1K", "10 k", "4.7kΩ", "1kohm", "4k7 Ω", "100nF", "5 V", "2.2MHz", "3k\u2126"];
    const plain = ["1.5k", "1M", "1k", "10k", "4.7k", "1k", "4.7k", "100n", "5", "2.2M", "3k"];
    expect(spelled.map((text) => Object.values(Quantity.spelled(text) ?? {}).join(""))).toEqual(plain);
    for (const wrong of ["2,2k", "1.5k3", "1k5k", "10 5", "1e3V", "1kX", "k", "1.2.3", ""]) {
      expect(Quantity.read(wrong), wrong).toBeUndefined();
    }
    expect(Quantity.meant("2,2k")).toBe("2.2k");
    expect(Quantity.misfit("10 ohm", "F")).toBe("a capacitance is in F, not Ω");
    const fitting = ["10u F", "10uF F", "1f F", "1F F", "5m Ω", "1kV V or A", "230V V RMS", "2V V per unit"].map(
      (each) => {
        const [text = "", ...field] = each.split(" ");
        return Quantity.misfit(text, field.join(" "));
      },
    );
    expect(fitting.filter((why) => why !== undefined)).toEqual([]);
    expect(Caption.value("4k7Ω", "Ω")).toBe("4.7 kΩ");
    expect(Quantity.written(0.0012, "A")).toBe("1.2 mA");
    expect([0.5, 27.015].map((value) => Quantity.written(value, "°C"))).toEqual(["0.5 °C", "27.015 °C"]);
    const held = [61, 17, 170].map((value) => NetValue.held(["0", "1", "Z", "X"], 4, value));
    expect(held).toEqual(["0XX1", 5, "ZZZZ"]);
    // A shared bus is measured by its number and written by what its wires hold.
    const bus = {
      name: "w",
      unit: "",
      kind: "net",
      terminals: [],
      probe: undefined,
      column: 3,
      coded: 4,
      phase: undefined,
      unwrapped: undefined,
      states: ["0", "1", "Z", "X"],
      bits: 4,
    } as const;
    expect(ReadingsOrder.written({ signal: bus, value: undefined, coded: 61 })).toBe("61");
  });
});

describe("what is installed", () => {
  it("is said in the lines of About and of the folders", () => {
    const about = {
      version: "0.1.0",
      simulator: "0.5.0",
      piperine: "8b5e8bcb1b020942",
      compiler: null,
      releases: "https://example.org",
    };
    expect(Installation.aboutLines(new Json(about))).toEqual([
      ["Volterine", "0.1.0"],
      ["Simulator", "Piperine 0.5.0, built in (8b5e8bcb1b02)"],
      ["Rust compiler", "none found"],
    ]);
    const folders = [
      { name: "Cache", path: "/c", bytes: 21_500_000 },
      { name: "Settings", path: "/s", bytes: 312 },
    ];
    expect(Installation.folderLines(new Json(folders)).map((each) => each.size)).toEqual(["21.5 MB", "312 B"]);
  });
});

describe("a drawing not saved", () => {
  it("is handed over half a minute after a change, once, and taken back as a change", async () => {
    const calls: string[] = [];
    const studio = new Studio({
      call: (name) => {
        calls.push(name);
        return Promise.resolve(new Json({}));
      },
      chooseFolder: undefined,
      bytes: () => Promise.resolve(new Float64Array()),
      guardClosing: () => () => undefined,
    });
    const clock: [() => void, number][] = [];
    const recovery = new Recovery(studio.store, studio.backend, (work, wait) => void clock.push([work, wait]));
    recovery.watch();
    const design = DesignReader.empty();
    studio.store.set({ tabs: [States.tab("/p", design)], active: "/p" });
    expect(clock).toEqual([]);
    const changed = { ...design, grounds: [[0, 0] as const] };
    studio.store.update({ design: changed });
    studio.store.update({ design: changed });
    expect(clock.map(([, wait]) => wait)).toEqual([30_000]);
    clock[0]?.[0]();
    await recovery.hand();
    expect(calls).toEqual(["keep_recovery"]);
    // Back to what is on disk, by a save or by undoing: the copy goes, and the same drawing is copied when it is back.
    studio.store.update({ design });
    expect(calls).toEqual(["keep_recovery", "drop_recovery"]);
    studio.store.update({ design: changed });
    clock[1]?.[0]();
    expect(calls).toEqual(["keep_recovery", "drop_recovery", "keep_recovery"]);
    studio.store.update({ design });
    // Taken, the copy stays: it is the only one until the drawing is saved.
    const kept = { ...changed };
    studio.store.update({ recovery: { design: kept, at: 0 } });
    recovery.take("/p");
    expect([studio.store.tab()?.design, studio.store.tab()?.history.canUndo()]).toEqual([changed, true]);
    expect(calls.filter((name) => name === "drop_recovery").length).toBe(2);
  });
});

describe("the last projects", () => {
  it("are listed latest first, each once, and kept between windows", () => {
    const recent = ["/a", "/b", "/c", "/a"].reduce(Sessions.latest.bind(Sessions), []);
    expect(recent).toEqual(["/a", "/c", "/b"]);
    const session = { recent, open: ["/c"], active: "/c" };
    expect(Sessions.read(new Json(session))).toEqual(session);
  });

  it("are written only once what was kept has been taken", async () => {
    const calls: unknown[] = [];
    const kept = { recent: ["/a"], open: [], active: "", theme: "dark", compiler: "machine" };
    const studio = new Studio({
      call: (name, asked) => {
        calls.push(name === "keep_settings" ? asked["settings"] : name);
        const report = { path: "/s/report.txt", text: "a panic" };
        const answer =
          name === "settings" ? { settings: kept, projects: "/d/Volterine", notice: "set aside", report } : {};
        return Promise.resolve(new Json(answer));
      },
      chooseFolder: undefined,
      bytes: () => Promise.resolve(new Float64Array()),
      guardClosing: () => () => undefined,
    });
    studio.keeping.keep(Sessions.empty(), "system", "carried");
    await studio.keeping.start();
    const { recent, theme, parent, notice } = studio.store.get();
    expect([recent, theme, parent, notice]).toEqual([["/a"], "dark", "/d/Volterine", "set aside"]);
    expect(studio.store.get().report?.text).toBe("a panic");
    studio.keeping.keep({ recent, open: ["/a"], active: "/a" }, theme, studio.store.get().compiler);
    await studio.keeping.settled();
    expect(calls).toEqual([
      "settings",
      "catalog",
      { recent, open: ["/a"], active: "/a", theme: "dark", compiler: "machine" },
    ]);
  });

  it("open again but for one that moved, which is said", async () => {
    const design: unknown = JSON.parse(JSON.stringify(DesignReader.empty()));
    const studio = new Studio({
      call: (_, { directory }) =>
        directory === "/here" || directory === "/last"
          ? Promise.resolve(new Json({ directory, design, board: null, boardFault: null, boardNewer: false }))
          : Promise.reject(new Error("`/moved`: no such file")),
      chooseFolder: undefined,
      bytes: () => Promise.resolve(new Float64Array()),
      guardClosing: () => () => undefined,
    });
    studio.projects.recall({ recent: [], open: ["/here", "/moved", "/last"], active: "/here" });
    await studio.projects.boot();
    const { tabs, active, notice } = studio.store.get();
    expect([tabs.map((tab) => tab.directory), active]).toEqual([["/here", "/last"], "/here"]);
    expect(notice).toBe("`/moved`: no such file");
  });
});
