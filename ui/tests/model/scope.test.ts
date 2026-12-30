//! The rules of the scope: its steps of 1, 2 and 5, what auto-set chooses, the screen about a trigger and what is said
//! of rows that are gone.

import { describe, expect, it } from "vitest";

import { Scope } from "../../src/model/Scope";

describe("a scope", () => {
  it("goes a step of 1, 2, 5 at a time", () => {
    expect([1.2e-6, 3, 7, 1e-3].map((value) => Scope.step(value))).toEqual([2e-6, 5, 10, 1e-3]);
    expect([Scope.next(2e-3, 1), Scope.next(2e-3, -1), Scope.next(5, 1), Scope.next(1, -1)]).toEqual([
      5e-3, 1e-3, 10, 0.5,
    ]);
  });

  it("is set by itself to a few periods, or to the last hundredth of the run with none", () => {
    const measured = { spans: [[-1, 3], undefined], period: 1e-3 } as const;
    const set = Scope.auto(Scope.NEW, ["a", "b"], measured, [0, 1]);
    expect([set.per, set.level, set.channels["a"]]).toEqual([2e-4, 1, { per: 1, at: 1 }]);
    expect(Scope.auto(Scope.NEW, ["a"], { spans: [[2, 2]], period: undefined }, [0, 1]).per).toBe(1e-3);
  });

  it("shows ten divisions about its trigger, the last ten with none, and says what is gone", () => {
    expect(Scope.search(1, 100)).toEqual({ before: 95, since: 0 });
    expect(Scope.screen(1, 100, 90)).toEqual({ from: 85, to: 95, fired: 90 });
    expect(Scope.screen(1, 100, undefined)).toEqual({ from: 90, to: 100 });
    expect(Scope.said({ from: 90, to: 100 }, undefined)).toBe("no trigger");
    expect(Scope.said({ from: 1, to: 2, fired: 1.5 }, 1.2)).toContain("no longer kept");
  });
});
