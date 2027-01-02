/** What the switch of values puts on the sheet: each value's text, and its place when it has one. */

import { FastWords } from "./FastWords";
import { Connectivity } from "./Connectivity";
import type { Component, Design } from "./Design";
import { Operating, type OperatingResult } from "./Operating";
import { Geometry, type Box, type Segment } from "./Geometry";
import { Placement, type Spot } from "./Placement";
import { NetTypes } from "./NetTypes";
import { NetValue, type Room } from "./NetValue";
import { Quantity } from "./Quantity";
import type { Sheet } from "./Sheet";
import { Subjects } from "./Subjects";

/** What the switch of values may show. */
export const VALUES_SHOWN = ["off", "voltages", "all"] as const;

/** One position of the switch. */
export type ValuesShown = (typeof VALUES_SHOWN)[number];

/** Below this zoom no value is written: the text would be too small to read. */
export const LEAST_ZOOM = 0.6;

/** One value of the sheet. */
export interface SheetValue {
  /** `voltage net`, `current identity` or `meter identity`. */
  readonly key: string;
  readonly measures: "voltage" | "current" | "meter";
  /** The colour of the type of a net's wire, by its name in the theme. */
  readonly colour?: string | undefined;
  /** Of a meter, whether the drawing changed since its run; the other values are stale all together. */
  readonly stale?: boolean;
  readonly text: string;
  /** What it says when it is pointed at. */
  readonly told?: string | undefined;
  /** Absent when the sheet has no free place for it. */
  readonly at: Spot | undefined;
}

/** The values of one drawing. */
export interface Written {
  readonly values: readonly SheetValue[];
  readonly stale: boolean;
  readonly note: string | undefined;
}

/** The room left for a voltage that changes as the run goes. */
const USUAL = "-888 mV";

/** The places of the values of the moment on one drawing, each chosen when first needed and kept. */
interface Places {
  readonly placement: Placement;
  readonly spots: Map<string, Spot | undefined>;
}

/** The laying of the values. */
export class SheetValues {
  /** What was laid on each drawing, for its last result and switch. */
  private static readonly laid = new WeakMap<Design, { result: string; written: Written }>();

  /** The places of the values of the moment, by drawing. */
  private static readonly places = new WeakMap<Design, Places>();

  /** The values of `sheet` that the switch at `shown` asks for. */
  public static of(sheet: Sheet, result: OperatingResult, shown: ValuesShown): Written {
    const { summary, data, ended, moment } = result;
    if (moment !== undefined) {
      return SheetValues.moment(sheet, moment, shown);
    }
    const key = JSON.stringify([
      shown,
      summary?.run,
      summary?.stale,
      summary?.superseded,
      summary?.state,
      data?.run,
      ended?.run,
      ended?.stale,
      ended?.rows,
      ended?.state,
    ]);
    let found = SheetValues.laid.get(sheet.design);
    if (found?.result !== key) {
      const placement = new Placement(sheet);
      const laid = SheetValues.lay(sheet, result, shown, placement);
      const meters = SheetValues.meters(sheet, ended, (component, text) => placement.current(component, text));
      found = { result: key, written: { ...laid, values: [...laid.values, ...meters] } };
      SheetValues.laid.set(sheet.design, found);
    }
    return found.written;
  }

  /** The values of the moment of a live run: new texts at places kept for the drawing. */
  private static moment(sheet: Sheet, live: NonNullable<OperatingResult["moment"]>, shown: ValuesShown): Written {
    let places = SheetValues.places.get(sheet.design);
    if (places === undefined) {
      places = { placement: new Placement(sheet), spots: new Map() };
      SheetValues.places.set(sheet.design, places);
    }
    const { placement, spots } = places;
    const kept = (key: string, place: () => Spot | undefined): Spot | undefined => {
      if (!spots.has(key)) {
        spots.set(key, place());
      }
      return spots.get(key);
    };
    const types = NetTypes.of(sheet);
    const voltages = shown === "off" ? [] : [...Operating.moment(sheet, live)];
    const values = voltages.map(([net, value]): SheetValue => {
      const key = `voltage ${net}`;
      const at = kept(key, () => placement.voltage(net, SheetValues.room(sheet, net)));
      const text = SheetValues.ofNet(sheet, net, value, "sheet");
      return { key, measures: "voltage", colour: types.typeOf(net)?.label, text, at };
    });
    const meters = SheetValues.meters(sheet, live, (component) =>
      kept(`meter ${component.id}`, () => placement.current(component, USUAL)),
    );
    return { values: [...values, ...meters], stale: live.stale, note: undefined };
  }

  /**
   * The longest text the value of the net `net` usually takes: by its type, a voltage's for a quantity, and for a net
   * of levels or whole numbers that of all its bits set.
   */
  private static room(sheet: Sheet, net: string): string {
    const types = NetTypes.of(sheet);
    const type = types.typeOf(net);
    if (type === undefined || (type.states === undefined && type.whole !== true)) {
      return USUAL;
    }
    const width = types.widthOf(net);
    return NetValue.written({ type: { ...type, states: undefined, whole: true }, width }, 2 ** width - 1, "sheet");
  }

  /** The box of `drawn` with what of `written` lies outside it. */
  public static around(drawn: Box, written: Written): Box {
    const boxes = written.values.flatMap(({ at, text }) => (at === undefined ? [] : [Placement.written(at, text)]));
    return Geometry.union([drawn, ...boxes]) ?? drawn;
  }

  /** The arrow of a current `value` that enters the first terminal of `component`. */
  public static arrow(sheet: Sheet, component: Component, value: number): string {
    const [first, second] = sheet.catalog.terminals(component).map((terminal) => terminal.at);
    const [across, down] = [(second?.[0] ?? 0) - (first?.[0] ?? 0), (second?.[1] ?? 0) - (first?.[1] ?? 0)];
    const forward = Math.abs(across) >= Math.abs(down) ? across >= 0 : down >= 0;
    const arrows = Math.abs(across) >= Math.abs(down) ? ["→", "←"] : ["↓", "↑"];
    return arrows[forward === value >= 0 ? 0 : 1] ?? "";
  }

  /** The value of the net `net`, written by its type. */
  public static ofNet(sheet: Sheet, net: string, value: number, room: Room): string {
    const types = NetTypes.of(sheet);
    const type = types.typeOf(net);
    return type === undefined
      ? SheetValues.volts(value)
      : NetValue.written({ type, width: types.widthOf(net) }, value, room, 3);
  }

  /** The value of the net of `wire` at the operating point; none when it has none. */
  public static ofWire(sheet: Sheet, operating: Operating, wire: Segment, room: Room): string | undefined {
    const net = Connectivity.of(sheet).netOfWire(wire);
    const value = operating.voltages.get(net);
    return value === undefined ? undefined : SheetValues.ofNet(sheet, net, value, room);
  }

  /** A voltage as the sheet writes it: what is left of a solver's nought is nought. */
  public static volts(value: number): string {
    return Quantity.written(Math.abs(value) < 1e-9 ? 0 : value, "V", 3);
  }

  /** A current as the sheet writes it, with the way it goes through its part. */
  public static amperes(sheet: Sheet, component: Component, value: number): string {
    const size = Math.abs(value) < 1e-12 ? 0 : Math.abs(value);
    const written = Quantity.written(size, "A", 3);
    return size === 0 ? written : `${SheetValues.arrow(sheet, component, value)} ${written}`;
  }

  /** What each meter ends at, beside it, whatever the switch says: it is what the part is for. */
  private static meters(
    sheet: Sheet,
    ended: OperatingResult["ended"],
    place: (component: Component, text: string) => Spot | undefined,
  ): SheetValue[] {
    const subjects = new Subjects(sheet);
    const nets = Connectivity.of(sheet);
    return sheet.design.components.flatMap((component): SheetValue[] => {
      const shows = sheet.catalog.part(component.part)?.shows;
      if (shows === undefined || ended === undefined) {
        return [];
      }
      const terminal = `${component.name}.${shows.output}`;
      const lasting = subjects.identified(terminal);
      const reading = ended.readings.find(
        (each) => each.signal.kind !== "current" && each.signal.terminals.includes(lasting),
      );
      const net = nets.netOfTerminal(terminal);
      if (reading?.value === undefined || net === undefined) {
        return [];
      }
      const written = SheetValues.metered(sheet, net, reading.value, shows.unit);
      const about = FastWords.about(written, ended.fast);
      // A meter of a run that goes says what time it reads.
      const [, last] = ended.reach ?? [0, 0];
      const text = ended.state === "running" ? `${about} at ${Quantity.written(last, "s")}` : about;
      const at = place(component, text);
      const told = ended.fast === undefined ? undefined : FastWords.from(ended.fast);
      return [{ key: `meter ${component.id}`, measures: "meter", stale: ended.stale, text, told, at }];
    });
  }

  /** The number of a meter with its unit: a unit of a quantity takes a prefix, a sign such as `%` does not. */
  private static metered(sheet: Sheet, net: string, value: number, unit: string): string {
    if (/^[A-Za-z]/.test(unit)) {
      return Quantity.written(value, unit, 3);
    }
    // A meter's count is read as a count, however many bits its bus has.
    const counts = NetTypes.of(sheet).typeOf(net)?.whole === true;
    const number = counts ? String(Math.round(value)) : SheetValues.ofNet(sheet, net, value, "sheet");
    return unit === "" ? number : `${number} ${unit}`;
  }

  /** Lays the values: the voltages first, each kind in the order of the drawing. */
  private static lay(sheet: Sheet, result: OperatingResult, shown: ValuesShown, placement: Placement): Written {
    if (shown === "off") {
      return { values: [], stale: false, note: undefined };
    }
    const operating = new Operating(sheet, result);
    const nets = new Set(Connectivity.of(sheet).terminalNets().values());
    const voltages = [...nets].flatMap((net): SheetValue[] => {
      const value = operating.voltages.get(net);
      if (value === undefined) {
        return [];
      }
      const text = SheetValues.ofNet(sheet, net, value, "sheet");
      const colour = NetTypes.of(sheet).typeOf(net)?.label;
      return [{ key: `voltage ${net}`, measures: "voltage", colour, text, at: placement.voltage(net, text) }];
    });
    const currents = sheet.design.components.flatMap((component): SheetValue[] => {
      const value = shown === "all" ? operating.currents.get(component.id) : undefined;
      if (value === undefined) {
        return [];
      }
      const text = SheetValues.amperes(sheet, component, value);
      return [{ key: `current ${component.id}`, measures: "current", text, at: placement.current(component, text) }];
    });
    return { values: [...voltages, ...currents], stale: operating.stale, note: operating.note };
  }
}
