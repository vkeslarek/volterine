/** The lines the panel shows of one part at an operating point, and the search through all its values. */

import type { Component } from "./Design";
import type { Operating } from "./Operating";
import { Quantity } from "./Quantity";
import type { DeviceReadout, ModelValue } from "./ResultAnswers";
import type { Sheet } from "./Sheet";
import { SheetValues } from "./SheetValues";

/** One line: what it is and what it reads. */
export interface DeviceRow {
  readonly title: string;
  readonly text: string;
}

/** Lines of a part's values. */
export class DeviceRows {
  /**
   * The lines shown first: the current and voltage of a part of two terminals, what the model's entry names, and the
   * region. A value that is not known has no line.
   */
  public static main(
    sheet: Sheet,
    component: Component,
    operating: Operating,
    readout: DeviceReadout | undefined,
  ): DeviceRow[] {
    const current = operating.currents.get(component.id);
    const across = operating.across(component);
    const rows: DeviceRow[] = [];
    if (current !== undefined) {
      rows.push({ title: "Current", text: SheetValues.amperes(sheet, component, current) });
    }
    if (across !== undefined) {
      rows.push({ title: "Voltage across", text: SheetValues.volts(across) });
    }
    for (const { title, value, unit } of readout?.main ?? []) {
      rows.push({ title, text: Quantity.written(value, unit) });
    }
    if (readout?.region !== undefined) {
      rows.push({ title: "Region", text: readout.region });
    }
    return rows;
  }

  /** The values whose name or meaning holds `search`. */
  public static found(all: readonly ModelValue[], search: string): readonly ModelValue[] {
    const wanted = search.trim().toLowerCase();
    return all.filter((value) => `${value.name} ${value.about}`.toLowerCase().includes(wanted));
  }

  /** The number of a value of the whole list, whose unit the model does not say. */
  public static number(value: number | undefined): string {
    return value === undefined ? "no value" : String(Number(value.toPrecision(6)));
  }
}
