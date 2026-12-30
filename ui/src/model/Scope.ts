/**
 * A scope: ten divisions of time across and eight up, a trigger that holds a repeating signal still, and auto-set. It
 * keeps no rows: it says what stretch of the result is on its screen, and holding keeps that stretch.
 */

import type { Range } from "../plot/AxisScale";
import { Quantity } from "./Quantity";

/** The divisions across and up. */
export const DIVISIONS = { across: 10, up: 8 } as const;

/** Which crossing fires the trigger. */
export const SLOPES = ["rising", "falling", "either"] as const;

/** One channel: its units a division and the value at the middle of the screen. */
export interface ChannelScale {
  readonly per: number;
  readonly at: number;
}

/** What a scope is set to. */
export interface ScopeSettings {
  /** Seconds a division; absent shows the last hundredth of the run. */
  readonly per?: number | undefined;
  /** The scale of each channel, by the key of its curve. */
  readonly channels: Readonly<Record<string, ChannelScale>>;
  /** The channel the trigger watches, by the key of its curve; absent is the first. */
  readonly source?: string | undefined;
  readonly slope: (typeof SLOPES)[number];
  readonly level: number;
  /** The stretch on the screen while it is held, and the instant of its trigger. */
  readonly held?: Screen | undefined;
  /** Whether it holds at the next trigger. */
  readonly single: boolean;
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
}

/** The rules of a scope. */
export class Scope {
  /** A scope just opened. */
  public static readonly NEW: ScopeSettings = { channels: {}, slope: "rising", level: 0, single: false };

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

  /** Seconds a division: what is set, else what shows the last hundredth of a run of `reach`. */
  public static per(settings: ScopeSettings, reach: readonly [number, number]): number {
    const whole = reach[1] - reach[0];
    return settings.per ?? (whole > 0 ? Scope.step(whole / 100 / DIVISIONS.across) : 1e-6);
  }

  /** Where the trigger is looked for: the latest that leaves the screen full, back over a hundred divisions. */
  public static search(per: number, last: number): { before: number; since: number } {
    return { before: last - (per * DIVISIONS.across) / 2, since: last - per * 100 };
  }

  /** The screen around the trigger, or the last ten divisions when none fired. */
  public static screen(per: number, last: number, fired: number | undefined): Screen {
    const half = (per * DIVISIONS.across) / 2;
    return fired === undefined ? { from: last - 2 * half, to: last } : { from: fired - half, to: fired + half, fired };
  }

  /** Two to five periods across, each channel filling six divisions about its middle, the trigger at its own. */
  public static auto(
    settings: ScopeSettings,
    keys: readonly string[],
    measured: Measured,
    reach: readonly [number, number],
  ): ScopeSettings {
    const channels: Record<string, ChannelScale> = {};
    keys.forEach((key, place) => {
      const [least, greatest] = measured.spans[place] ?? [0, 0];
      const size = greatest - least || Math.abs(greatest) || 1;
      channels[key] = { per: Scope.step(size / 6), at: (least + greatest) / 2 };
    });
    const source = Math.max(0, keys.indexOf(settings.source ?? ""));
    const span = measured.spans[source];
    const per = measured.period === undefined ? undefined : Scope.step((2 * measured.period) / DIVISIONS.across);
    return {
      ...settings,
      per: per ?? Scope.per({ ...settings, per: undefined }, reach),
      channels,
      level: span === undefined ? 0 : (span[0] + span[1]) / 2,
      held: undefined,
    };
  }

  /** What a screen says of its trigger and of rows it no longer has. */
  public static said(screen: Screen, keptFrom: number | undefined): string {
    if (keptFrom !== undefined && screen.from < keptFrom) {
      return `These rows are no longer kept: the run keeps from ${Quantity.written(keptFrom, "s")}.`;
    }
    return screen.fired === undefined ? "no trigger" : `trigger at ${Quantity.written(screen.fired, "s")}`;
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
