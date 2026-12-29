/** What stands in the way of a save stays on screen until a later save answers. */

import { describe, expect, it } from "vitest";

import { Json } from "../../src/model/Json";
import { States } from "../../src/model/State";
import { Studio } from "../../src/model/Studio";
import { Bench } from "./support";

describe("faults of a save", () => {
  const fault = {
    message: "`src/port.msl` is not as Volterine wrote it",
    element: null,
    at: null,
    parts: [],
    wires: [],
  };
  let standing = [fault];
  const studio = new Studio({
    call: (name) => {
      if (name === "save_project") {
        return Promise.resolve(new Json({ issues: [], inTheWay: standing }));
      }
      return Promise.resolve(new Json({ issues: [], nets: [] }));
    },
    chooseFolder: undefined,
    bytes: () => Promise.resolve(new Float64Array()),
    guardClosing: () => () => undefined,
  });
  studio.store.set({ catalog: Bench.catalog(), tabs: [States.tab("/p", Bench.sheet().design)], active: "/p" });
  const problems = () => {
    const tab = studio.store.tab();
    return tab === undefined ? [] : States.problems(tab).map((issue) => issue.message);
  };

  it("they stay over an edit and a check, and over Save and close, and go with a clean save", async () => {
    await studio.projects.save("/p");
    expect(problems()).toEqual([fault.message]);
    studio.editing.apply(studio.store.sheet()?.grounded([0, 0]));
    await studio.projects.analyze();
    expect(problems()).toEqual([fault.message]);
    await studio.projects.saveAndClose("/p");
    expect(studio.store.get().tabs).toHaveLength(1);
    expect(problems()).toEqual([fault.message]);
    standing = [];
    await studio.projects.saveAndClose("/p");
    expect(studio.store.get().tabs).toHaveLength(0);
  });
});

/** A core whose answers to a save are held back, and given in the order the test chooses. */
class SlowDisk {
  private readonly held: { design: unknown; give: (fault?: string) => void }[] = [];
  /** The commands asked, in order. */
  public readonly asked: string[] = [];
  /** The drawing the last save carried out left on disk. */
  public written: unknown = undefined;
  public readonly studio = new Studio({
    call: (name, given) => {
      this.asked.push(name);
      if (name !== "save_project") {
        return name === "open_project"
          ? Promise.reject(new Error("not this one"))
          : Promise.resolve(new Json({ issues: [], nets: [] }));
      }
      return new Promise((done, failed) => {
        const give = (fault?: string): void => {
          if (fault !== undefined) {
            failed(new Error(fault));
            return;
          }
          this.written = given["design"];
          done(new Json({ issues: [], inTheWay: [] }));
        };
        this.held.push({ design: given["design"], give });
      });
    },
    chooseFolder: undefined,
    bytes: () => Promise.resolve(new Float64Array()),
    guardClosing: () => () => undefined,
  });

  public constructor() {
    this.studio.store.set({ catalog: Bench.catalog(), tabs: [States.tab("/p", Bench.sheet().design)], active: "/p" });
  }

  public get travelling(): number {
    return this.held.length;
  }

  /** The drawing of the tab after a ground laid at `x`. */
  public edited(x: number): unknown {
    this.studio.editing.apply(this.studio.store.sheet()?.grounded([x, 0]));
    return this.studio.store.tab()?.design;
  }

  /** Answers the newest save under way, the worst order there is, and lets what follows from it happen. */
  public async answer(fault?: string): Promise<void> {
    this.held.pop()?.give(fault);
    await new Promise((done) => setTimeout(done));
  }
}

describe("saves of one project", () => {
  it("go one after another, only the newest drawing waiting, and the last one is on disk", async () => {
    const disk = new SlowDisk();
    const { projects } = disk.studio;
    let ended = false;
    void projects.save("/p").then(() => (ended = true));
    disk.edited(1);
    void projects.save("/p");
    const newest = disk.edited(2);
    void projects.save("/p");
    expect(disk.travelling).toBe(1);
    await disk.answer();
    // What waits for a save, as a run does, waits for the newest drawing.
    expect([disk.travelling, ended]).toEqual([1, false]);
    await disk.answer();
    expect([disk.travelling, ended]).toEqual([0, true]);
    expect(disk.written).toBe(newest);
    expect(disk.asked.filter((name) => name === "save_project")).toHaveLength(2);
    expect(projects.unsaved()).toBe(false);

    // What is said of a save that failed goes once one goes well.
    void projects.save("/p");
    await disk.answer("the disk is full");
    expect(disk.studio.store.get().notice).toBe("the disk is full");
    void projects.save("/p");
    await disk.answer();
    expect(disk.studio.store.get().notice).toBeUndefined();
  });

  it("tell of one that failed and go on, and hold the closing and the opening until the last is answered", async () => {
    const disk = new SlowDisk();
    const { projects, store } = disk.studio;
    void projects.save("/p");
    const newest = disk.edited(1);
    void projects.save("/p");
    await disk.answer("the disk is full");
    expect(store.get().notice).toBe("the disk is full");
    projects.close("/p");
    void projects.open("/p");
    expect(projects.unsaved()).toBe(true);
    expect([store.get().tabs.length, store.get().dialog.kind, disk.asked.includes("open_project")]).toEqual([
      1,
      "none",
      false,
    ]);
    await disk.answer();
    expect(disk.written).toBe(newest);
    expect([store.get().tabs.length, store.get().dialog.kind, disk.asked.includes("open_project")]).toEqual([
      0,
      "none",
      true,
    ]);
  });
});
