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
