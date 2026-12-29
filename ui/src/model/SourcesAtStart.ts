/**
 * What the sources of a drawing give at an operating point. A source with a waveform is taken at its value at time 0,
 * which the sheet does not show: the line that says so, and what it says when the whole circuit is at rest.
 */

import type { Component } from "./Design";
import type { Operating } from "./Operating";
import { Quantity } from "./Quantity";
import { SheetValues } from "./SheetValues";
import type { Sheet } from "./Sheet";

/** How many sources the line names before it counts the rest. */
const NAMED = 4;
/** Below this a source gives nothing. */
const NOUGHT = 1e-12;

/** One source and what it gives, when that is known. */
interface Given {
  readonly name: string;
  readonly value: number | undefined;
  readonly unit: string;
}

/** The sentences about the sources of one drawing. */
export interface AtStart {
  /** `Sources are taken at t = 0: V1 0 V, V2 0 V`. */
  readonly line: string;
  /** Every source named, for the pointer to tell. */
  readonly whole: string;
  /** The source to change when every source gives nothing; absent otherwise. */
  readonly atRest: string | undefined;
}

/** Reading the sources. */
export class SourcesAtStart {
  /**
   * The sentences for `sheet` with what `operating` solved; none when no source has a waveform, and none while the
   * drawing is not the one that was solved.
   */
  public static of(sheet: Sheet, operating: Operating): AtStart | undefined {
    const sources = sheet.design.components.filter(
      (component) => sheet.catalog.part(component.part)?.hasWaveform === true,
    );
    const changing = sources.filter((component) => component.waveform !== undefined);
    const [first] = changing;
    if (first === undefined || operating.stale) {
      return undefined;
    }
    const given = changing.map((component) => SourcesAtStart.given(sheet, operating, component));
    const named = given.map((each) => SourcesAtStart.written(each));
    const rest = named.length > NAMED ? `, and ${String(named.length - NAMED)} more` : "";
    const nothing = sources
      .map((component) => SourcesAtStart.given(sheet, operating, component))
      .every(({ value }) => value !== undefined && Math.abs(value) < NOUGHT);
    return {
      line: `Sources are taken at t = 0: ${named.slice(0, NAMED).join(", ")}${rest}`,
      whole: named.join(", "),
      atRest: nothing ? first.name : undefined,
    };
  }

  /** What `component` gives: the voltage across it, or the current through it. */
  private static given(sheet: Sheet, operating: Operating, component: Component): Given {
    const unit = sheet.catalog.part(component.part)?.signal ?? "V";
    const value = unit === "A" ? operating.currents.get(component.id) : operating.across(component);
    return { name: component.name, value, unit };
  }

  /** A source's name with what it gives, or alone while that is not known. */
  private static written({ name, value, unit }: Given): string {
    if (value === undefined) {
      return name;
    }
    const size = Math.abs(value) < NOUGHT ? 0 : value;
    return `${name} ${unit === "V" ? SheetValues.volts(size) : Quantity.written(size, "A", 3)}`;
  }
}
