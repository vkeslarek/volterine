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

  it("is set by itself to a few periods, and gives a later channel a scale of its own alone", () => {
    const measured = { spans: [[-1, 3], undefined], period: 1e-3, settled: true } as const;
    const set = Scope.auto(Scope.NEW, ["a", "b"], measured, 1, true);
    expect([set.per, set.level, set.channels["a"]]).toEqual([2e-4, 1, { per: 1, at: 1 }]);
    // A period measured a hair over gives the same.
    expect(Scope.auto(Scope.NEW, ["a"], { ...measured, period: 1.008e-3 }, 1, true).per).toBe(2e-4);
    // A time a division chosen before the first auto-set stays.
    expect(Scope.first({ ...Scope.NEW, per: 5e-4 }, ["a"], measured, 1)).toEqual({
      ...Scope.auto(Scope.NEW, ["a"], measured, 1, true),
      per: 5e-4,
    });
    const later = {
      spans: [
        [0, 1],
        [0, 60],
      ],
      period: 7,
      settled: true,
    } as const;
    const added = Scope.auto(set, ["a", "c"], later, 1, false);
    expect([added.per, added.channels["a"], added.channels["c"]?.per]).toEqual([2e-4, { per: 1, at: 1 }, 10]);
    // Up to half a stretch a division a screen and one to look back are in what a run keeps by itself; a slower one is
    // offered too, and asks it to keep two of its screens.
    expect([Scope.within(1e-3), Scope.per(Scope.NEW, 1e-3), Scope.per({ ...set, per: 10 }, 1e-3)]).toEqual([
      5e-4, 1e-4, 10,
    ]);
    expect(Scope.kept(10)).toBe(200);
    expect(Scope.auto(Scope.NEW, ["a"], later, 0.5, true).per).toBe(0.5);
  });

  it("shows ten divisions about its trigger, the last ten with none, and says what is gone", () => {
    expect(Scope.search(1, 100)).toEqual({ before: 95, since: -5 });
    expect(Scope.screen(1, 0, 100, 90)).toEqual({ from: 85, to: 95, fired: 90 });
    expect(Scope.screen(1, 0, 100, undefined)).toEqual({ from: 90, to: 100 });
    expect(Scope.said({ from: 90, to: 100 }, {})).toBe("no trigger");
    const longer = { first: 97, last: 100, filling: true };
    expect(Scope.said({ from: 90, to: 100 }, { keptFrom: 97 }, longer)).toBe(
      "Filling this screen: 3 s of 10 s so far.",
    );
    // It is told of the rows on the screen, whatever the time a division is now.
    const peaks = { from: 97, to: 98.5 };
    const told = [97, 98.5].map((from) => Scope.said({ from, to: from + 1, fired: from }, { peaks }, longer));
    expect(told).toEqual(["triggered, peaks kept", "triggered"]);
    expect(Scope.said({ from: 98.5, to: 99 }, { peaks: { from: 97 } })).toBe("no trigger, peaks kept");
    expect(Scope.said({ from: 1, to: 2, fired: 1.5 }, { keptFrom: 1.2 })).toContain("no longer kept");
    expect(Scope.moved({ from: 4, to: 6 }, -10, { from: 1, to: 9 })).toEqual({ from: 1, to: 3 });
  });

  it("writes each label of an axis with the digits that tell it from the next", () => {
    const volts = Scope.labels([3.572, 3.57, 3.568, 3.566], 0.002, "V");
    expect(volts).toEqual(["3.572 V", "3.57 V", "3.568 V", "3.566 V"]);
    expect(Scope.labels([1, 0.5, 0], 0.5, "V")).toEqual(["1 V", "500 mV", "0 V"]);
  });

  it("lets go of a trigger two screens old, and waits for a signal that is slower than that", async () => {
    // A division of 1 s: a screen is 10 s, and its trigger is looked for 5 s back or more.
    const fired = (crossings: readonly number[], last: number, single = false) =>
      Scope.fired(1, last, single, (before, since) =>
        Promise.resolve([...crossings].reverse().find((at) => at <= before && at >= since)),
      );
    // A step, its ringing, and rest: held for two screens, then let go, and taken again when crossings come back.
    const ringing = [40, 40.8, 41.6];
    const after = await Promise.all([58, 62, 80].map((last) => fired(ringing, last)));
    expect(after).toEqual([41.6, undefined, undefined]);
    expect(await fired([...ringing, 90], 96)).toBe(90);
    // Armed for a single shot, an event long gone at the look is still taken.
    expect(await fired(ringing, 100, true)).toBe(41.6);
    // Bursts of ringing, and periods of some screens and of nearly all that is looked through: never let go.
    const many = (period: number, burst: readonly number[]) =>
      Array.from({ length: 12 }, (_, place) => burst.map((each) => 3 + place * period + each)).flat();
    for (const crossings of [many(30, [0, 0.8, 1.6]), many(50, [0, 8, 17, 27]), many(25, [0]), many(96, [0])]) {
      const period = (crossings.at(-1) ?? 0) / 11;
      const looks = Array.from({ length: 300 }, (_, place) => 5 * period + place * (period / 47));
      const lost = await Promise.all(looks.map((last) => fired(crossings, last)));
      expect(lost.filter((each) => each === undefined)).toEqual([]);
    }
  });

  it("says of peaks off the screen, and sets again what was measured while it moved only if nobody touched it", () => {
    const scale = { per: 1, at: 0 };
    const samples = (y: number[]) =>
      ({ kind: "samples", x: new Float64Array(y.length), y: new Float64Array(y) }) as const;
    const shown = (y: number[]) => ({ trace: samples(y), scale, unit: "V" });
    expect(Scope.beyond([shown([-4, 4])])).toEqual([]);
    // Every channel says what it has on each side, on a short line of its own.
    const named = [
      { ...shown([0, 6]), name: "a" },
      { ...shown([-48, 5]), name: "b" },
    ];
    expect(Scope.beyond(named)).toEqual(["a ↑ 6 V", "b ↑ 5 V ↓ -48 V"]);
    // A rest that is zero but for the solver's rounding is written as zero.
    const rest = { ...shown([2, 3]), scale: { per: 1, at: 5 }, reach: [-2e-8, 3] as const };
    expect(Scope.beyond([rest])).toEqual(["peaks ↓ 0 V"]);
    // A peak auto-set left out is said though the screen in front has none of it, and rounding is none.
    expect(Scope.beyond([{ ...shown([0, 1]), reach: [0, 48] }])).toEqual(["peaks ↑ 48 V"]);
    expect(Scope.beyond([{ trace: samples([5 + 1e-14]), scale: { per: 1e-15, at: 5 }, unit: "V" }])).toEqual([]);
    const made = { ...Scope.NEW, per: 1e-3, channels: { a: scale } };
    expect(Scope.untouched(made, { ...made, single: true })).toBe(true);
    expect(Scope.untouched(made, { ...made, channels: { a: { per: 2, at: 0 } } })).toBe(false);
    // Later than all that came, and than a screen.
    expect([Scope.again(5, 1e-3, 1e-3), Scope.again(1e-3, 1e-3, 1)]).toEqual([10, 20.001]);
  });

  it("keeps the newest rows on the screen within a second of the clock, and rolls a slow sweep", async () => {
    // A start-up crossing at 0 and nothing after: 200 ms a division, 12 ms of circuit time a second.
    const crossing = (before: number) => Promise.resolve(before >= 0 ? 0 : undefined);
    const look = (per: number, last: number, pace: number | undefined, single = false) => {
      const rolling = !single && Scope.rolls(per, pace, false);
      return Scope.look(per, { first: 0, last, pace, rolling, single }, crossing);
    };
    expect(await look(0.2, 1.128, 0.0122)).toEqual({ from: 0, to: 2, since: 0 });
    expect(await look(0.2, 5, 0.0122)).toEqual({ from: 3, to: 5 });
    // The run goes: whatever its pace and the screen, the newest row is on it or not long off it.
    for (const pace of [1e-3, 0.0122, 0.1, 1, 10]) {
      for (const per of [0.002, 0.02, 0.05, 0.2]) {
        for (const last of [0.3, 1.2, 2.5, 30]) {
          const screen = await look(per, last, pace);
          expect((last - screen.to) / pace).toBeLessThanOrEqual(1);
          expect(screen.from).toBeGreaterThanOrEqual(0);
        }
      }
    }
    // A fast screen is triggered as ever, from no earlier than the first row; Single waits on a slow one.
    expect(await look(0.02, 0.15, 0.2)).toEqual({ from: 0, to: 0.2, fired: 0 });
    expect(await look(0.2, 5, 0.0122, true)).toEqual({ from: 0, to: 2, fired: 0 });
    // Into the roll above two seconds a screen, out under one; a time a division anew decides anew.
    expect([
      Scope.rolls(0.1, 0.6, false),
      Scope.rolls(0.1, 0.6, true),
      Scope.rolls(0.1, 1.2, true),
      Scope.rolls(0.1, 0.4, false),
      Scope.rolls(0.1, undefined, true),
    ]).toEqual([false, true, false, true, true]);
    expect(Scope.said({ from: 0, to: 2 }, {}, { first: 0, last: 1, filling: true }, true)).toBe("rolling");
  });

  it("frames all of a run where nothing repeats, and says nothing of its time a division at its start", () => {
    // An overshoot to 8 V that settles at 3.98 V: of late it rests, and has no period.
    const late = { spans: [[3.98, 3.98]], period: undefined, settled: true } as const;
    const measured = Scope.whole(late, [[0, 8]], 0, 1.1);
    const set = Scope.auto(Scope.NEW, ["a"], measured, 100, true);
    expect([set.per, set.channels["a"], set.level]).toEqual([0.2, { per: 2, at: 4 }, 4]);
    expect(Scope.first(Scope.NEW, ["a"], measured, 100).per).toBeUndefined();
    const sine = { spans: [[-1, 1]], period: 1e-3, settled: true } as const;
    expect(Scope.whole(sine, [[-1, 1]], 0, 1.1)).toBe(sine);
  });
});
