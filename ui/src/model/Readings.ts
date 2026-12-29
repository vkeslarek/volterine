/** What the two cursors read, and what lies between them. */

import type { Answered } from "./Computed";
import { NetValue } from "./NetValue";
import { Quantity } from "./Quantity";

/** The value of one curve at both cursors; `NaN` where a cursor is not. */
export interface CurveReading {
  /** What tells its line from the others. */
  readonly key: string;
  readonly name: string;
  readonly unit: string;
  /** What the curve holds, when it is one of a few things, as written. */
  readonly states?: readonly string[] | undefined;
  /** What is written of each, when not the number itself: what the wires hold, for those with states. */
  readonly saidA?: number | undefined;
  readonly saidB?: number | undefined;
  /** The bits of its wire. */
  readonly bits?: number | undefined;
  readonly colour: number;
  readonly a: number;
  readonly b: number;
  /** Whether cursor A or B stands on this curve. */
  readonly holdsA: boolean;
  readonly holdsB: boolean;
}

/** One line of the readout. */
export interface Fact {
  readonly name: string;
  readonly text: string;
}

/** Writing what the cursors read. */
export class CursorFacts {
  /** What stands where a measurement has no number. */
  public static lack(answer: Answered | undefined): string {
    if (answer?.kind === "fault") {
      return answer.fault.message;
    }
    return answer?.kind === "reason" ? answer.reason : "…";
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

  /** `Δx`, `Δy`, `Δy/Δx` and `1/Δx` between cursor A and cursor B, on the curves they stand on. */
  public static between(
    atA: number | undefined,
    atB: number | undefined,
    unit: string,
    readings: readonly CurveReading[],
  ): Fact[] {
    if (atA === undefined || atB === undefined) {
      return [];
    }
    const width = atB - atA;
    const from = readings.find((reading) => reading.holdsA);
    const to = readings.find((reading) => reading.holdsB);
    const facts: Fact[] = [{ name: "Δx", text: CursorFacts.written(width, unit) }];
    if (from !== undefined && to !== undefined && from.unit === to.unit) {
      // A difference with a value that is not there, or is infinite, is no number.
      const rise = Number.isFinite(to.b - from.a) ? to.b - from.a : Number.NaN;
      facts.push({ name: "Δy", text: CursorFacts.written(rise, from.unit) });
      facts.push({ name: "Δy/Δx", text: CursorFacts.slope(rise, width, from.unit, unit) });
    }
    const inverse = unit === "s" ? "Hz" : unit === "Hz" ? "s" : "";
    facts.push({ name: "1/Δx", text: width === 0 ? "—" : Quantity.written(1 / Math.abs(width), inverse) });
    return facts;
  }
}
