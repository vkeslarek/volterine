/** The pointer and the keys on the model: drags, clicks, what is hit, what is joined and what one step undoes. */

import { describe, expect, it, vi } from "vitest";

import { Json } from "../../src/model/Json";
import { Keys } from "../../src/model/Keys";
import type { Design } from "../../src/model/Design";
import { Fields } from "../../src/model/Fields";
import { Forms } from "../../src/model/Forms";
import { Geometry, type Point } from "../../src/model/Geometry";
import { Pointing } from "../../src/model/Pointing";
import { RunWords } from "../../src/model/RunWords";
import { Sheet } from "../../src/model/Sheet";
import { Studio } from "../../src/model/Studio";
import { States } from "../../src/model/State";
import { TOOLS } from "../../src/model/Tool";
import { Viewport } from "../../src/model/Viewport";
import { Bench, Dice, Drawing } from "./support";

/** A studio over a drawing, with a clock of its own and every call to the core noted. */
class Desk {
  public readonly studio: Studio;
  public readonly pointing: Pointing;
  public readonly calls: string[] = [];
  public time = 0;

  public constructor(design: Design, zoom = 1.6) {
    this.studio = new Studio({
      call: (name) => {
        this.calls.push(name);
        return Promise.resolve(
          new Json(name === "save_project" ? { issues: [], inTheWay: [] } : { job: this.calls.length }),
        );
      },
      chooseFolder: undefined,
      bytes: () => Promise.resolve(new Float64Array()),
      guardClosing: () => () => undefined,
    });
    const view = new Viewport(zoom, 0, 0);
    this.studio.store.set({ catalog: Bench.catalog(), tabs: [States.tab("/p", design, view)], active: "/p" });
    this.pointing = new Pointing(this.studio.store, this.studio.editing, this.studio.results, () => this.time);
  }

  public get design(): Design {
    return this.studio.store.tab()?.design ?? Bench.sheet().design;
  }

  public screen(x: number, y: number): Point {
    return this.studio.store.tab()?.viewport.screen([x, y]) ?? [x, y];
  }

  public down(x: number, y: number): void {
    this.pointing.down({ screen: this.screen(x, y), button: 0, control: false, shift: false });
  }

  public move(x: number, y: number): void {
    this.pointing.move(this.screen(x, y));
  }

  public up(x: number, y: number): void {
    this.pointing.up(this.screen(x, y));
  }

  public click(x: number, y: number): void {
    this.time += 1000;
    this.down(x, y);
    this.up(x, y);
  }

  public drag(...path: Point[]): void {
    const [first = [0, 0], ...rest] = path;
    this.time += 1000;
    this.down(...first);
    for (const point of rest) {
      this.move(...point);
    }
    this.up(...(rest.at(-1) ?? first));
  }
}

/** Two resistors in line with their wire, a ground, a label and both probes. */
class Circuit {
  public static make(): Design {
    let design = Bench.laid(Bench.laid(Bench.sheet().design, "two", [10, 10]), "two", [26, 10]);
    design = Bench.sheet(design).wired([
      [13, 10, 23, 10],
      [7, 10, 7, 16],
      [29, 10, 29, 16],
      [7, 16, 29, 16],
    ]);
    design = Bench.sheet(design).grounded([18, 16]).design;
    design = Bench.sheet(design).labelled([20, 10], "mid").design;
    design = Bench.sheet(design).probed([16, 10])?.design ?? design;
    return Bench.sheet(design).probed([13, 10])?.design ?? design;
  }
}

describe("a drag", () => {
  it("starts after four pixels, so a click with a tremor moves nothing", () => {
    const made = Circuit.make();
    const desk = new Desk(made);
    const press = desk.screen(10.49, 10.49);
    desk.pointing.down({ screen: press, button: 0, control: false, shift: false });
    desk.pointing.move([press[0] + 3, press[1]]);
    desk.pointing.up([press[0] + 3, press[1]]);
    expect(desk.design).toEqual(made);
  });

  it("that comes back to where it was pressed leaves the drawing and the history as they were", () => {
    const design = Circuit.make();
    const dice = new Dice(5);
    const holds: Point[] = [
      [10, 10],
      [26, 10],
      [18, 16.8],
      [21.5, 10],
      [17, 8.8],
    ];
    for (const hold of holds) {
      for (let round = 0; round < 20; round += 1) {
        const desk = new Desk(design);
        const wander = Array.from({ length: 6 }, (): Point => [
          hold[0] + dice.below(21) - 10,
          hold[1] + dice.below(21) - 10,
        ]);
        desk.drag(hold, ...wander, hold);
        expect(desk.design).toEqual(design);
        expect(desk.studio.store.tab()?.history.canUndo()).toBe(false);
      }
    }
  });

  it("of a ground, a label or a voltage probe stretches a wire and parts nothing", () => {
    const design = Circuit.make();
    const nets = Drawing.nets(Bench.sheet(design));
    const holds: [Point, (after: Design) => Point | undefined][] = [
      [[18, 16.8], (after) => after.grounds[0]],
      [[21.5, 10], (after) => after.labels[0]?.at],
      [[17, 8.8], (after) => after.probes.find((probe) => probe.measures === "voltage")?.at],
    ];
    for (const [hold, at] of holds) {
      const desk = new Desk(design);
      desk.drag(hold, [hold[0] + 1, hold[1] + 4]);
      const sheet = Bench.sheet(desk.design);
      expect(Drawing.nets(sheet)).toEqual(nets);
      expect(at(desk.design)).not.toEqual(at(design));
      expect(sheet.connections().filter((each) => !each.joined)).toEqual([]);
    }
  });

  it("of a current probe takes it from terminal to terminal, and far from any leaves it", () => {
    const desk = new Desk(Circuit.make());
    const current = () => desk.design.probes.find((probe) => probe.measures === "current")?.terminal;
    expect(current()).toBe("R1.n");
    // The disc of the probe of R1.n, at (13, 10), is up and to the right of it.
    desk.drag([14, 8.8], [24, 8.8]);
    expect(current()).toBe("R2.p");
    expect(desk.design.wires).toEqual(Circuit.make().wires);
    desk.drag([24, 8.8], [60, 60]);
    expect(current()).toBe("R2.p");
  });

  it("goes by the last place allowed, and says it is refused", () => {
    const desk = new Desk(Circuit.make());
    desk.down(26, 10);
    desk.move(26, 8);
    // So far left that the wire to R2.p would run through R1.p.
    desk.move(4, 10);
    expect(desk.studio.store.get().gesture).toMatchObject({ kind: "move", by: [0, -2], blocked: true });
  });

  it("of a ground one step from an open terminal is put on it, and two steps away stays where it is", () => {
    // A resistor lying: its open ends at 7 and 13 along the row 10.
    const desk = new Desk(Bench.laid(Bench.sheet().design, "two", [10, 10]));
    desk.studio.store.set({ tool: { kind: "ground" } });
    desk.click(7, 11);
    desk.click(14, 10);
    desk.click(7, 12);
    expect(desk.design.grounds).toEqual([
      [7, 10],
      [13, 10],
      [7, 12],
    ]);
    // A wire then drawn down to where the ground was put ends on the ground: nothing hangs under its symbol.
    desk.studio.store.set({ tool: TOOLS.wire });
    desk.click(7, 10);
    desk.click(7, 11);
    expect([desk.design.wires, desk.studio.store.get().tool]).toEqual([[], TOOLS.wire]);
  });

  it("of a ground put on a wire stays on the wire, though an open terminal is a step away", () => {
    const laid = Bench.laid(Bench.sheet().design, "two", [10, 10]);
    const desk = new Desk({ ...laid, wires: [[4, 11, 9, 11]] });
    desk.studio.store.set({ tool: { kind: "ground" } });
    desk.click(7, 11);
    expect(desk.design.grounds).toEqual([[7, 11]]);
  });

  it("is dropped by Esc and by a button that goes up elsewhere", () => {
    const made = Circuit.make();
    const desk = new Desk(made);
    desk.down(10, 10);
    desk.move(10, 4);
    desk.pointing.cancel();
    desk.up(10, 4);
    expect(desk.design).toEqual(made);
    desk.studio.store.set({ tool: { kind: "place", part: "two", turn: 0, mirror: false }, dragging: true });
    desk.pointing.release();
    expect(desk.studio.store.get().dragging).toBe(false);
  });
});

describe("a click", () => {
  it("lays one part, never two alike on one spot", () => {
    const desk = new Desk(Bench.sheet().design);
    desk.studio.store.set({ tool: { kind: "place", part: "two", turn: 0, mirror: false } });
    desk.click(5, 5);
    desk.click(5, 5);
    expect(desk.design.components).toHaveLength(1);
    expect(desk.studio.store.get().notice).toBeDefined();
  });

  it("takes a mark where it is drawn, and starts no wire from it but with the wire tool", () => {
    const desk = new Desk(Circuit.make());
    desk.click(18, 16);
    expect(desk.studio.store.tab()?.selection).toEqual(new Set(["ground:18,16"]));
    expect(desk.studio.store.get().tool).toEqual(TOOLS.select);
    desk.studio.store.set({ tool: TOOLS.wire });
    desk.click(18, 16);
    expect(desk.studio.store.get().tool).toMatchObject({ kind: "wire", from: [18, 16] });
  });

  it("twice on a part hands the keys to it, and on a wire starts one only after a pause", () => {
    const desk = new Desk(Circuit.make());
    desk.click(10, 10);
    expect(desk.studio.store.get().naming).toBeUndefined();
    desk.down(10, 10);
    desk.up(10, 10);
    desk.time += 100;
    desk.down(10, 10);
    desk.up(10, 10);
    expect(desk.studio.store.get().naming).toEqual({ key: "component:R1" });
  });

  it("with the probe tool takes what is within twelve pixels and names it", () => {
    const desk = new Desk(Circuit.make());
    desk.studio.store.set({ tool: TOOLS.probe });
    // Eight pixels off the terminal of R2.n at 16 pixels to the step.
    desk.click(29, 9.5);
    const last = desk.design.probes.at(-1);
    expect([last?.measures, last?.terminal]).toEqual(["current", "R2.n"]);
    expect(desk.studio.store.get().naming).toEqual({ key: `probe:${last?.name ?? ""}` });
    desk.studio.store.set({ tool: TOOLS.probe });
    desk.click(22, 16.6);
    expect(desk.design.probes.at(-1)).toMatchObject({ measures: "voltage", at: [22, 16] });
    desk.studio.store.set({ tool: TOOLS.probe });
    desk.click(50, 50);
    expect(desk.studio.store.get().tool).toEqual(TOOLS.probe);
  });

  it("far out still hits a wire and a terminal", () => {
    const desk = new Desk(Circuit.make(), 0.2);
    // At 2 pixels to the step, two steps are four pixels.
    desk.click(18, 17.5);
    expect([...(desk.studio.store.tab()?.selection ?? [])][0]).toMatch(/^(wire|ground):/);
    desk.click(13, 11.5);
    expect(desk.studio.store.get().tool).toMatchObject({ kind: "wire", from: [13, 10] });
    desk.studio.store.set({ tool: TOOLS.select });
    desk.click(10, 9.8);
    expect(desk.studio.store.tab()?.selection).toEqual(new Set(["component:R1"]));
  });
});

describe("what is drawn", () => {
  it("is hit where it is drawn: a supply by its bar and name, a long label by the end of its text", () => {
    const sheet = Bench.sheet(Bench.sheet().labelled([5, 5], "a_very_long_name").design);
    expect(sheet.elementAt([13, 4.4])).toBe("label:a_very_long_name:5,5");
    const grounded = Bench.sheet(Bench.sheet().grounded([0, 0]).design);
    expect(grounded.elementAt([0.8, 1.4])).toBe("ground:0,0");
  });

  it("says at every end whether it is joined", () => {
    let design = Bench.laid(Bench.sheet().design, "two", [0, 0]);
    design = Bench.sheet(design).wired([[3, 0, 8, 0]]);
    design = Bench.sheet(design).labelled([20, 20], "loose").design;
    const open = Bench.sheet(design)
      .connections()
      .filter((each) => !each.joined)
      .map((each) => Geometry.key(each.at));
    expect(open.sort()).toEqual(["-3,0", "20,20", "8,0"]);
  });

  it("has a probe target: a terminal before a wire, the nearest point of a wire, else nothing", () => {
    const sheet = Bench.sheet(Circuit.make());
    expect(sheet.probeTarget([13.4, 10.2], 1, 1)).toEqual({ at: [13, 10], measures: "current" });
    expect(sheet.probeTarget([18.2, 10.4], 1, 1)).toEqual({ at: [18, 10], measures: "voltage" });
    expect(sheet.probeTarget([40, 40], 1, 1)).toBeUndefined();
  });
});

describe("a step to undo", () => {
  it("is one wire, whatever the clicks it took", () => {
    const desk = new Desk(Bench.sheet().design);
    desk.studio.store.set({ tool: TOOLS.wire });
    desk.click(0, 0);
    desk.click(5, 3);
    desk.click(9, 8);
    desk.pointing.cancel();
    expect(desk.design.wires.length).toBeGreaterThan(2);
    desk.studio.editing.undo();
    expect(desk.design.wires).toEqual([]);
  });

  it("gives back a deleted probe", () => {
    const made = Circuit.make();
    const desk = new Desk(made);
    const [probe] = made.probes;
    desk.studio.store.update({ selection: new Set(probe === undefined ? [] : [Keys.probe(probe)]) }, "/p");
    desk.studio.editing.remove();
    expect(desk.design.probes).toHaveLength(made.probes.length - 1);
    desk.studio.editing.undo();
    expect(desk.design.probes).toEqual(made.probes);
  });

  it("leaves the settings of the run", () => {
    const desk = new Desk(Bench.sheet().design);
    desk.studio.editing.apply(desk.studio.store.sheet()?.grounded([0, 0]));
    desk.studio.runner.settings({ analysis: "ac" });
    desk.studio.editing.undo();
    expect([desk.design.grounds.length, desk.design.run.analysis]).toEqual([0, "ac"]);
  });
});

describe("a name", () => {
  it("that is illegal or taken is refused with the reason", () => {
    const sheet = new Sheet(Circuit.make(), Bench.catalog());
    const [first] = sheet.design.components;
    expect(first === undefined ? undefined : Fields.renamedComponent(sheet, first, "R2")).toEqual({
      fault: "R2 is taken.",
    });
    expect(first === undefined ? "" : JSON.stringify(Fields.renamedComponent(sheet, first, "1x"))).toContain(
      "is not a name",
    );
  });
});

describe("a name the simulator keeps", () => {
  it("is refused with the reason, for a part, a net and a probe", () => {
    const sheet = new Sheet(Circuit.make(), Bench.catalog());
    const [first] = sheet.design.components;
    const [wire] = sheet.design.wires;
    if (first === undefined || wire === undefined) {
      throw new Error("the circuit has a part and a wire");
    }
    const kept = (name: string) => ({
      fault: `${name} is a name the simulator keeps for itself: choose another, such as ${name}1.`,
    });
    expect(Fields.renamedComponent(sheet, first, "PI")).toEqual(kept("PI"));
    expect(Fields.renamedComponent(sheet, first, "v")).toEqual(kept("v"));
    expect(Fields.namedNet(sheet, wire, "v")).toEqual(kept("v"));
    expect(Fields.renamedComponent(sheet, first, "out")).toEqual(kept("out"));
    expect(Fields.namedNet(sheet, wire, "out")).toEqual(kept("out"));
    const probe = { id: "x", name: "p1", measures: "voltage", at: [0, 0] } as const;
    expect(Fields.renamedProbe(sheet, probe, "out")).toEqual(kept("out"));
    expect(Fields.renamedProbe(sheet, probe, "v")).not.toHaveProperty("fault");
    expect(Fields.namedNet(sheet, wire, "PI")).not.toHaveProperty("fault");
  });
});

describe("runs", () => {
  it("are one at a time: a second, or the closing of the tab, ends the first", async () => {
    const desk = new Desk(Circuit.make());
    desk.studio.store.set({
      runs: { "/p": { directory: "/p", checking: false, analysis: undefined, job: 7, status: undefined } },
    });
    await desk.studio.runner.stop();
    // A stopped run is followed by asking what results it left.
    expect(desk.calls).toEqual(["stop_job", "results"]);
    desk.studio.projects.close("/p", true);
    // The closing of a project also ends what still reads its models' values.
    expect(desk.calls).toEqual(["stop_job", "results", "stop_job", "close_project"]);
    expect(States.run(desk.studio.store.get(), "/p")).toBeUndefined();
  });
});

/** A core whose every run of `stopped` ends as cancelled, the others as done. */
class Queue {
  public readonly studio: Studio;
  public readonly ran: string[] = [];

  public constructor(stopped: string) {
    const design = { ...Circuit.make() };
    this.studio = new Studio({
      call: (name, given) => {
        if (name === "start_run") {
          this.ran.push(String(given.analysis));
          return Promise.resolve(new Json({ job: this.ran.length, analysis: given.analysis }));
        }
        const state = this.ran.at(-1) === stopped ? "cancelled" : "done";
        const status = { state, stage: "", elapsed: 1, share: null, issues: [] };
        return Promise.resolve(new Json(name === "poll_job" ? status : { issues: [], inTheWay: [] }));
      },
      chooseFolder: undefined,
      bytes: () => Promise.resolve(new Float64Array()),
      guardClosing: () => () => undefined,
    });
    const run = { ...design.run, ticked: ["op", "ac", "noise"] as const };
    const tab = States.tab("/p", { ...design, run }, new Viewport(1, 0, 0));
    this.studio.store.set({ catalog: Bench.catalog(), tabs: [tab], active: "/p" });
  }
}

describe("one analysis of several that is cancelled", () => {
  it("leaves the others to be run, and says which", async () => {
    const queue = new Queue("ac");
    await queue.studio.runner.start("start_run");
    expect(queue.ran).toEqual(["op", "ac"]);
    const run = States.run(queue.studio.store.get());
    expect(run?.left).toEqual(["noise"]);
    expect(run === undefined ? "" : RunWords.state(run)).toBe("Cancelled; not run: Noise");
    const first = run?.status === undefined ? undefined : { ...run, status: { ...run.status, stage: "preparing" } };
    const building = first === undefined ? undefined : { ...first.status, state: "running" as const, elapsed: 3 };
    expect(first === undefined || building === undefined ? "" : RunWords.state({ ...first, status: building })).toBe(
      "Compiling these parts, the first time only… 3.0 s",
    );
    expect(run !== undefined && RunWords.quiet(run)).toBe(false);
    await queue.studio.runner.start("start_run", run?.left);
    expect(queue.ran).toEqual(["op", "ac", "noise"]);
    expect(States.run(queue.studio.store.get())?.left).toBeUndefined();
  });
});

describe("the faults of a form", () => {
  const field = { id: "from", title: "From", unit: "Hz", kind: "number", more: true, optional: false } as const;
  const form = {
    analysis: "noise",
    title: "Noise",
    about: "",
    fields: [{ ...field, value: "1x", choices: [], fault: "`From`: `1x` is not a number" }],
    problems: ["`From`: `1x` is not a number", "Another"].map((message) => ({
      message,
      element: undefined,
      at: undefined,
      parts: [],
      wires: [],
      detail: undefined,
      offer: undefined,
    })),
    warnings: [],
    ports: [],
  } as const;

  it("are told once, on their field, and open the fields kept closed", () => {
    expect(Forms.under(form).map((problem) => problem.message)).toEqual(["Another"]);
    expect(Forms.hidden(form)).toBe(true);
    expect(Forms.hidden({ ...form, fields: [] })).toBe(false);
  });
});

/** A core whose jobs go, or are held, until they are stopped. */
class Jobs {
  public readonly studio: Studio;
  private readonly states: string[] = [];
  /** Whether the next run asked for is told as made already. */
  public unchanged = false;

  public constructor() {
    const design = Circuit.make();
    this.studio = new Studio({
      call: (name, given) => {
        const job = Number(given.job);
        if (name === "start_run" && this.unchanged) {
          return Promise.resolve(new Json({ job: null, analysis: "transient", same: "1" }));
        }
        if (name === "start_run") {
          this.states.push("running");
          return Promise.resolve(new Json({ job: this.states.length - 1, analysis: "transient" }));
        }
        if (name === "pause_job" || name === "stop_job") {
          this.states[job] = name === "pause_job" ? "paused" : "cancelled";
        }
        const status = { state: this.states[job], stage: "", elapsed: 1, share: null, issues: [] };
        return Promise.resolve(new Json(name === "poll_job" ? status : { issues: [], inTheWay: [], results: [] }));
      },
      chooseFolder: undefined,
      bytes: () => Promise.resolve(new Float64Array()),
      guardClosing: () => () => undefined,
    });
    const tabs = ["/a", "/b"].map((each) => States.tab(each, design, new Viewport(1, 0, 0)));
    this.studio.store.set({ catalog: Bench.catalog(), tabs, active: "/a" });
  }

  /** What the run of each project is at. */
  public get at(): (string | undefined)[] {
    return ["/a", "/b"].map((each) => States.run(this.studio.store.get(), each)?.status?.state);
  }
}

describe("the runs of two projects", () => {
  it("leave a live run going when Run makes none, and stop it for one that is made", async () => {
    const jobs = new Jobs();
    const { runner, store } = jobs.studio;
    void runner.live();
    await vi.waitFor(() => {
      expect(jobs.at[0]).toBe("running");
    });
    jobs.unchanged = true;
    await runner.start("start_run");
    expect(jobs.at[0]).toBe("running");
    jobs.unchanged = false;
    void runner.start("start_run");
    await vi.waitFor(() => {
      expect(store.get().runs["/a"]?.live).toBe(false);
    });
    await runner.stop();
  });

  it("go each on their own, but only one of them live", async () => {
    const jobs = new Jobs();
    const { runner, projects, store } = jobs.studio;
    void runner.live();
    await vi.waitFor(() => {
      expect(jobs.at[0]).toBe("running");
    });
    await runner.pause();
    await vi.waitFor(() => {
      expect(jobs.at[0]).toBe("paused");
    });
    projects.activate("/b");
    void runner.start("start_run", ["transient"]);
    await vi.waitFor(() => {
      expect(jobs.at).toEqual(["paused", "running"]);
    });
    void runner.live();
    await vi.waitFor(() => {
      expect(jobs.at).toEqual(["cancelled", "running"]);
    });
    expect(store.get().notice).toBe("The live run of a was stopped.");
    await runner.stop();
  });
});
