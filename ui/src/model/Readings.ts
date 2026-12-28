/** What the two cursors read, and what lies between them. */

import { Quantity } from "./Quantity";

/** The value of one curve at both cursors; `NaN` where a cursor is not. */
export interface CurveReading {
  readonly name: string;
  readonly unit: string;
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
  /** A value of a unit as it is written; decibels and degrees have no prefix. */
  public static written(value: number, unit: string): string {
    if (!Number.isFinite(value)) {
      return "—";
    }
    return unit === "dB" || unit === "°" ? `${value.toFixed(2)} ${unit}` : Quantity.written(value, unit);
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
      const rise = to.b - from.a;
      facts.push({ name: "Δy", text: CursorFacts.written(rise, from.unit) });
      const slope = `${from.unit}/${unit === "" ? "x" : unit}`;
      facts.push({ name: "Δy/Δx", text: width === 0 ? "—" : Quantity.written(rise / width, slope) });
    }
    const inverse = unit === "s" ? "Hz" : unit === "Hz" ? "s" : "";
    facts.push({ name: "1/Δx", text: width === 0 ? "—" : Quantity.written(1 / Math.abs(width), inverse) });
    return facts;
  }
}
