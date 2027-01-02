/**
 * A scope: ten divisions of time across and eight up, and a trigger that holds a repeating signal still. It keeps no
 * rows: it says what stretch of the run is on its screen, and holding keeps that stretch. What is on the vertical scale
 * and the time a division changes by the person or by auto-set alone.
 */

import type { Range } from "../plot/AxisScale";
import type { Trace } from "../plot/Trace";
import type { CurveName } from "./Curve";
import { Quantity } from "./Quantity";
import type { ResultSummary } from "./ResultAnswers";

/**
 * By how much of itself a measured period may be off: what a run starts with may still fade under the first periods, which
 * moves where each of them rises.
 */
const MEASURED = 1e-2;
/** The share of a level under which what moves is the solver's rounding. */
const ROUNDING = 1e-9;

/** The divisions across and up. */
export const DIVISIONS = { across: 10, up: 8 } as const;

/** Which crossing fires the trigger. */
export const SLOPES = ["rising", "falling", "either"] as const;

/** The most channels on the screen; digital ones, in lanes under it, are not counted. */
export const CHANNELS = 8;

/** One channel: its units a division and the value at the middle of the screen. */
export interface ChannelScale {
  readonly per: number;
  readonly at: number;
}

/** What a scope is set to, kept with the project. */
export interface ScopeSettings {
  /** Seconds a division; absent until it is chosen. */
  readonly per?: number | undefined;
  /** The scale of each channel, by the key of its curve. */
  readonly channels: Readonly<Record<string, ChannelScale>>;
  /** The channel the trigger watches, by the key of its curve; absent is the first. */
  readonly source?: string | undefined;
  readonly slope: (typeof SLOPES)[number];
  readonly level: number;
  /** Whether it holds at the next trigger. */
  readonly single: boolean;
  /** The channels asked for beside the probes, and the keys of those taken off. */
  readonly added: readonly CurveName[];
  readonly removed: readonly string[];
}

/** What is on the screen. */
export interface Screen {
  readonly from: number;
  readonly to: number;
  /** The instant the trigger fired; absent when none did. */
  readonly fired?: number | undefined;
}

/** What is known of the last rows: see the core's auto-set. */
export interface Measured {
  readonly spans: readonly (readonly [number, number] | undefined)[];
  readonly period: number | undefined;
  /** Whether the signals were settled when measured. */
  readonly settled: boolean;
}

/** One analog channel as the screen has it: its rows or their peaks, its scale and its unit. */
export interface Shown {
  readonly trace: Trace;
  readonly scale: ChannelScale;
  readonly unit: string;
  /** What it is called, when more than one is shown. */
  readonly name?: string | undefined;
  /** The least and the greatest of it in the rows the run keeps now, those off the screen among them. */
  readonly reach?: readonly [number, number] | undefined;
}

/** The rules of a scope. */
export class Scope {
  /** A scope just opened. */
  public static readonly NEW: ScopeSettings = {
    channels: {},
    slope: "rising",
    level: 0,
    single: false,
    added: [],
    removed: [],
  };

  /** The first of 1, 2, 5 and their tens that is `value` or more. */
  public static step(value: number): number {
    const ten = 10 ** Math.floor(Math.log10(value));
    const found = [1, 2, 5, 10].find((each) => each * ten >= value * (1 - 1e-9)) ?? 10;
    return Number((found * ten).toPrecision(1));
  }

  /** The step next to `value`, up or down. */
  public static next(value: number, direction: 1 | -1): number {
    return direction > 0 ? Scope.step(value * 1.5) : Scope.step(value / 2.6);
  }

  /** The slowest time a division offered. */
  public static readonly SLOWEST = 100;

  /** The simulated time a run is asked to keep at `per` seconds a division: a screen and one to look back. */
  public static kept(per: number): number {
    return 2 * DIVISIONS.across * per;
  }

  /**
   * The slowest time a division that what a run keeps by itself holds, of one that goes `stretch` seconds at a time: it
   * keeps ten stretches. A slower one makes it keep longer, by the peaks of its rows.
   */
  public static within(stretch: number): number {
    const half = Scope.step(stretch / 2);
    return half > stretch / 2 ? Scope.next(half, -1) : half;
  }

  /** Seconds a division: what is set, else a tenth of a stretch across one division. */
  public static per(settings: ScopeSettings, stretch: number): number {
    return Math.min(settings.per ?? Scope.step(stretch / DIVISIONS.across), Scope.SLOWEST);
  }

  /**
   * The earliest rows auto-set measures of a run that reached `reach` and goes `stretch` seconds at a time: the later
   * half of what came, and at most four stretches, so that what the run started with is left out.
   */
  public static since(reach: readonly [number, number] | undefined, stretch: number): number {
    const [first = 0, last = 0] = reach ?? [];
    return Math.max((first + last) / 2, last - 4 * stretch);
  }

  /**
   * Where the trigger is looked for: the latest that leaves the screen full, back over a hundred divisions from there,
   * so that a signal of nearly that period is not lost while its newest crossing has no full screen yet.
   */
  public static search(per: number, last: number): { before: number; since: number } {
    const before = last - (per * DIVISIONS.across) / 2;
    return { before, since: before - per * 100 };
  }

  /**
   * The instant the trigger fired for a run that reached `last`, `find` giving the latest crossing at or before a place;
   * none when it lost the signal, which is when the screen follows the newest rows. As the automatic mode of a scope, a
   * crossing is let go when it is older than two screens and than one and a half of the longest gap between the events
   * of the hundred divisions before it, so that a slow signal is waited for and the screen does not go to and fro. A
   * crossing within a screen of the event after it, as one of a ringing, is none of its own. Armed for a `single`
   * shot, nothing is let go for its age: the event waited for may be the only one.
   */
  public static async fired(
    per: number,
    last: number,
    single: boolean,
    find: (before: number, since: number) => Promise<number | undefined>,
  ): Promise<number | undefined> {
    const { before, since } = Scope.search(per, last);
    const fired = await find(before, since);
    const screen = per * DIVISIONS.across;
    if (fired === undefined || single || last - fired <= 2 * screen) {
      return fired;
    }
    let event = fired;
    for (;;) {
      const earlier = await find(event - screen, fired - per * 100);
      if (earlier === undefined) {
        return undefined;
      }
      if (last - fired <= 1.5 * (event - earlier)) {
        return fired;
      }
      event = earlier;
    }
  }

  /** The screen around the trigger, or the last ten divisions when none fired. */
  public static screen(per: number, last: number, fired: number | undefined): Screen {
    const half = (per * DIVISIONS.across) / 2;
    return fired === undefined ? { from: last - 2 * half, to: last } : { from: fired - half, to: fired + half, fired };
  }

  /** A held screen moved by `by` seconds, staying within what is kept. */
  public static moved(screen: Screen, by: number, kept: Range): Screen {
    const wide = screen.to - screen.from;
    const from = Math.max(kept.from, Math.min(screen.from + by, kept.to - wide));
    return { from, to: from + wide, fired: screen.fired };
  }

  /** A held screen at `per` seconds a division, its middle where it was. */
  public static retimed(screen: Screen, per: number): Screen {
    const middle = (screen.from + screen.to) / 2;
    const half = (per * DIVISIONS.across) / 2;
    return { from: middle - half, to: middle + half, fired: screen.fired };
  }

  /**
   * Each channel of `keys` filling six divisions about its middle. With `whole`, also two to five periods across and
   * the trigger at the middle of its own channel; without, only the channels that have no scale yet are given one.
   */
  public static auto(
    settings: ScopeSettings,
    keys: readonly string[],
    measured: Measured,
    most: number,
    whole: boolean,
  ): ScopeSettings {
    const channels: Record<string, ChannelScale> = { ...settings.channels };
    keys.forEach((key, place) => {
      if (whole || channels[key] === undefined) {
        const [least, greatest] = measured.spans[place] ?? [0, 0];
        // A level that is flat but for the solver's rounding is scaled as a flat one.
        const moves = greatest - least > ROUNDING * Math.max(1, Math.abs(greatest));
        const size = (moves ? greatest - least : Math.abs(greatest)) || 1;
        const per = Scope.step(size / 6);
        // The middle on a whole part of a division, so that the lines of the screen stand for round values.
        const at = Number((Math.round((least + greatest) / 2 / per) * per).toPrecision(12));
        channels[key] = { per, at };
      }
    });
    if (!whole) {
      return { ...settings, channels };
    }
    const span = measured.spans[Math.max(0, keys.indexOf(settings.source ?? ""))];
    // A period is measured from rows, a little off either way: one a hair over a step's is not given the next step.
    const two = measured.period === undefined ? undefined : 2 * measured.period * (1 - MEASURED);
    const fitted = two === undefined ? settings.per : Scope.step(two / DIVISIONS.across);
    const per = fitted === undefined ? undefined : Math.min(fitted, most);
    const level = span === undefined ? settings.level : (span[0] + span[1]) / 2;
    return { ...settings, per, channels, level };
  }

  /** The first scale of a scope: everything set by itself but the time a division, when the person chose one before. */
  public static first(settings: ScopeSettings, keys: readonly string[], measured: Measured, most: number) {
    const set = Scope.auto(settings, keys, measured, most, true);
    return { ...set, per: settings.per ?? set.per };
  }

  /**
   * Whether the scales an auto-set chose stand as it left them, so that it may be done once more for a signal that had
   * not settled.
   */
  public static untouched(made: ScopeSettings, now: ScopeSettings): boolean {
    const chosen = ({ per, level, channels }: ScopeSettings) => JSON.stringify([per, level, channels]);
    return chosen(made) === chosen(now);
  }

  /** The instant from which an auto-set of unsettled signals is done again: its rows then are all after `last`. */
  public static again(last: number, stretch: number, per: number): number {
    return last + Math.max(4 * stretch, 2 * per * DIVISIONS.across, last);
  }

  /**
   * What is said of what is off the screen: of each channel, what lies above it and below it in the rows on the screen
   * and in all that the run keeps, at the scale the channel has now; nothing when all of it is on the screen.
   */
  public static beyond(shown: readonly Shown[]): string | undefined {
    const told = shown.flatMap(({ trace, scale, unit, name, reach }) => {
      const [lows, highs] = trace.kind === "samples" ? [trace.y, trace.y] : [trace.least, trace.greatest];
      const least = lows.reduce((low, value) => (value < low ? value : low), reach?.[0] ?? Infinity);
      const greatest = highs.reduce((high, value) => (value > high ? value : high), reach?.[1] ?? -Infinity);
      const top = Scope.value(scale, 0);
      const bottom = Scope.value(scale, DIVISIONS.up);
      const sides = (
        [
          [(greatest - top) / scale.per, greatest, "above"],
          [(bottom - least) / scale.per, least, "below"],
        ] as const
      ).flatMap(([past, peak, side]) => {
        // In divisions past the edge: a hair over is a line on the edge, and the solver's rounding is no peak.
        const off = past > 0.1 && past * scale.per > ROUNDING * Math.max(1, Math.abs(peak));
        // A low level of nothing but rounding is written as nothing.
        const told = Math.abs(peak) > ROUNDING * 1e3 * Math.max(Math.abs(least), Math.abs(greatest)) ? peak : 0;
        return off ? [`to ${Quantity.written(told, unit, 3)} ${side}`] : [];
      });
      const whose = name === undefined ? "" : `${name} `;
      return sides.length === 0 ? [] : [`${whose}peaks ${sides.join(" and ")}`];
    });
    return told.length === 0 ? undefined : `${told.join("; ")} the screen`;
  }

  /**
   * What a screen says of its trigger and of rows the run no longer has, or has as the peaks of what came. `longer` is
   * said of a screen slower than what a run keeps by itself: the first instant there is, and whether rows still come to a
   * screen that follows them.
   */
  public static said(
    screen: Screen,
    kept: Pick<ResultSummary, "keptFrom" | "peaks">,
    longer?: { first: number; filling: boolean },
  ): string {
    if (longer?.filling === true && screen.from < longer.first) {
      // A screen looked at before the time base changed may end before the first row: it has none of them yet.
      const filled = Math.max(0, screen.to - longer.first);
      const [has, of] = [filled, screen.to - screen.from].map((each) => Quantity.written(each, "s"));
      return `Filling this screen: ${has ?? ""} of ${of ?? ""} so far.`;
    }
    const { keptFrom, peaks } = kept;
    if (keptFrom !== undefined && screen.from < keptFrom) {
      return `These rows are no longer kept: the run keeps from ${Quantity.written(keptFrom, "s")}.`;
    }
    const trigger = screen.fired === undefined ? "no trigger" : "triggered";
    const among = peaks !== undefined && screen.to > peaks.from && (peaks.to === undefined || screen.from < peaks.to);
    return among ? `${trigger}, peaks kept` : trigger;
  }

  /** The labels of an axis, `values` a `step` apart, each written with as many digits as tell it from its neighbours. */
  public static labels(values: readonly number[], step: number, unit: string): string[] {
    const largest = Math.max(...values.map(Math.abs));
    const places = largest > step ? Math.floor(Math.log10(largest)) - Math.floor(Math.log10(step) + 1e-9) + 1 : 3;
    const digits = Math.min(12, Math.max(3, places));
    return values.map((value) => Quantity.written(value, unit, digits));
  }

  /** The labels under `screen`, at every other line, from where it fired or else from its right edge. */
  public static times(screen: Screen): string[] {
    const wide = screen.to - screen.from;
    const every = (wide * 2) / DIVISIONS.across;
    const times = Array.from({ length: DIVISIONS.across / 2 + 1 }, (_, place) => {
      const from = screen.from + every * place - (screen.fired ?? screen.to);
      return Math.abs(from) < wide / 1000 ? 0 : from;
    });
    return Scope.labels(times, every, "s");
  }

  /** Where `value` of a channel stands, in divisions under the top of the screen. */
  public static down(scale: ChannelScale, value: number): number {
    return DIVISIONS.up / 2 - (value - scale.at) / scale.per;
  }

  /** The value of a channel at `down` divisions under the top. */
  public static value(scale: ChannelScale, down: number): number {
    return scale.at + (DIVISIONS.up / 2 - down) * scale.per;
  }

  /** The place of `at` across the screen, in divisions. */
  public static across(screen: Range, at: number): number {
    return ((at - screen.from) / (screen.to - screen.from)) * DIVISIONS.across;
  }
}
