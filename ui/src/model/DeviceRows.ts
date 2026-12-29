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
  /** What the pointer tells of it. */
  readonly hint?: string | undefined;
  /** Why a value the model has is not shown, which a mark in its place tells. */
  readonly held?: string | undefined;
}

/** Where the reading of the model's values is, in words, with what can be done about it. */
export interface Reading {
  readonly text: string;
  readonly act: "Stop" | "Try again";
}

/** Lines of a part's values. */
export class DeviceRows {
  /**
   * The lines shown first: the current and voltage of a part of two terminals, or of another those into and between its
   * terminals, then what the model's entry names and the region. The model's lines are there before their values are.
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
    if (readout === undefined) {
      return rows;
    }
    for (const { title, value, unit, hint, held } of [...readout.terminals, ...readout.main]) {
      const text = value === undefined ? DeviceRows.absent(readout) : Quantity.written(value, unit);
      rows.push({ title, text, hint, held });
    }
    if (readout.region !== undefined) {
      const { say, limit, held } = readout.region;
      rows.push({ title: "Region", text: say ?? DeviceRows.absent(readout), hint: limit, held });
    }
    return rows;
  }

  /** What is said of the reading of the model's values, and the way on from there; nothing once they are read. */
  public static reading({ state, said }: DeviceReadout): Reading | undefined {
    switch (state) {
      case "fetching":
        return { text: `Reading the model: ${said ?? "starting"}`, act: "Stop" };
      case "failed":
        return { text: `The model's values were not read: ${said ?? "no reason given"}`, act: "Try again" };
      case "stopped":
        return { text: "Reading stopped.", act: "Try again" };
      case "ready":
        return undefined;
    }
  }

  /** What stands for a value that is not there: on its way, or none. */
  private static absent(readout: DeviceReadout): string {
    return readout.state === "fetching" ? "…" : "—";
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
