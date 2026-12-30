/** What the two cursors read, and what lies between them. */

import type { Answered } from "./Computed";
import { FastWords, type FastMark } from "./FastWords";
import { Levels, type NumberForm } from "./Levels";
import { NetValue } from "./NetValue";
import { Quantity } from "./Quantity";

/** The value of one curve at both cursors; `NaN` where a cursor is not. */
export interface CurveReading {
  /** What tells its line from the others. */
  readonly key: string;
  readonly name: string;
  readonly unit: string;
  readonly colour: number;
  readonly a: number;
  readonly b: number;
  /** Whether cursor A or B stands on this curve. */
  readonly holdsA: boolean;
  readonly holdsB: boolean;
  /** Of a digital signal: its bits and the form it is written in. */
  readonly level?: {
    readonly bits: number;
    readonly form: NumberForm | undefined;
    readonly states?: readonly string[] | undefined;
  };
}

/** One line of the readout. */
export interface Fact {
  readonly name: string;
  readonly text: string;
}

/** The most letters of the value of a digital signal in a column of the readout: 32 bits in hexadecimal. */
const WIDEST = 10;

/** Writing what the cursors read. */
export class CursorFacts {
  /** What stands where a measurement has no number. */
  public static lack(answer: Answered | undefined): string {
    if (answer?.kind === "fault") {
      return answer.fault.message;
    }
    return answer?.kind === "reason" ? answer.reason : "…";
  }

  /** The value of a reading as it is written; a dash where there is none. */
  public static read(value: number, { unit, level }: Pick<CurveReading, "unit" | "level">): string {
    if (level === undefined) {
      return CursorFacts.written(value, unit);
    }
    return Number.isFinite(value) ? Levels.written(value, level.bits, level.form, level.states) : "—";
  }

  /** A value of a digital signal too long for its column, with its middle left out: both ends tell two apart. */
  public static short(text: string, { level }: Pick<CurveReading, "level">): string {
    const cut = level !== undefined && text.length > WIDEST;
    return cut ? `${text.slice(0, WIDEST / 2)}…${text.slice(1 - WIDEST / 2)}` : text;
  }

  /** Whether a unit is written without a prefix. */
  private static isBare(unit: string): boolean {
    return unit === "dB" || unit === "°" || unit === "%";
  }

  /**
   * A value of a unit as it is written; decibels and degrees have no prefix. A number without end, as the decibels of
   * zero, is `inf` or `-inf`; where there is no value a dash stands.
   */
  public static written(value: number, unit: string, states?: readonly string[], bits = 1): string {
    const held = NetValue.held(states, bits, value);
    if (held !== undefined) {
      return String(held);
    }
    if (value === -Infinity || value === Infinity) {
      return `${value > 0 ? "inf" : "-inf"} ${unit}`.trim();
    }
    if (!Number.isFinite(value)) {
      return "—";
    }
    // A count without a unit is told to its last digit.
    if (unit === "" && Number.isSafeInteger(value)) {
      return String(value);
    }
    return CursorFacts.isBare(unit) ? `${value.toFixed(2)} ${unit}` : Quantity.written(value, unit);
  }

  /** `rise / width` with its unit; a slope of decibels or degrees has no prefix. */
  private static slope(rise: number, width: number, unit: string, scale: string): string {
    const slope = rise / width;
    if (!Number.isFinite(slope)) {
      return "—";
    }
    const over = `${unit}/${scale === "" ? "x" : scale}`;
    return CursorFacts.isBare(unit) ? `${String(Number(slope.toPrecision(4)))} ${over}` : Quantity.written(slope, over);
  }

  /**
   * `Δx`, `Δy`, `Δy/Δx` and `1/Δx` between cursor A and cursor B, on the curves they stand on; what is read of the curves
   * is written as a number of a fast run when `fast` marks it.
   */
  public static between(
    atA: number | undefined,
    atB: number | undefined,
    unit: string,
    readings: readonly CurveReading[],
    fast?: FastMark,
  ): Fact[] {
    if (atA === undefined || atB === undefined) {
      return [];
    }
    const width = atB - atA;
    const from = readings.find((reading) => reading.holdsA);
    const to = readings.find((reading) => reading.holdsB);
    const facts: Fact[] = [{ name: "Δx", text: CursorFacts.written(width, unit) }];
    const analog = from?.level === undefined && to?.level === undefined;
    if (from !== undefined && to !== undefined && from.unit === to.unit && analog) {
      // A difference with a value that is not there, or is infinite, is no number.
      const rise = Number.isFinite(to.b - from.a) ? to.b - from.a : Number.NaN;
      facts.push({ name: "Δy", text: FastWords.about(CursorFacts.written(rise, from.unit), fast) });
      facts.push({ name: "Δy/Δx", text: FastWords.about(CursorFacts.slope(rise, width, from.unit, unit), fast) });
    }
    const inverse = unit === "s" ? "Hz" : unit === "Hz" ? "s" : "";
    facts.push({ name: "1/Δx", text: width === 0 ? "—" : Quantity.written(1 / Math.abs(width), inverse) });
    return facts;
  }
}
