/** The rows of a result as a table shows them: its columns, which rows are in view and what a copy holds. */

import type { PlotState } from "./Plot";
import { Legend } from "./Legend";
import type { ResultSummary } from "./ResultAnswers";
import type { Subjects } from "./Subjects";
import { CursorFacts } from "./Readings";
import { PlotLayout, type PaneKind } from "./PlotLayout";
import { NetValue, type Wired } from "./NetValue";

/** The height of a row, in CSS pixels; the theme draws rows to it. */
export const ROW = 22;
/** The tallest the scrolled content is: browsers bound it, and a longer table is scrolled in proportion. */
const TALLEST = 8_000_000;

/** One column after the scale. */
export interface TableColumn {
  readonly title: string;
  readonly unit: string;
  readonly column: number;
  readonly kind: PaneKind;
  /** The unit of the signal itself. */
  readonly own: string;
  /** The wire whose value the column holds, to write it by its type. */
  readonly wire?: Wired | undefined;
  /** With states, what the column's wires can hold, and how many they are. */
  readonly states?: readonly string[] | undefined;
  readonly bits?: number | undefined;
}

/** Laying out a table. */
export class Table {
  /** A column for each curve of the plot that the result has; magnitude and phase in an AC sweep. */
  public static columns(plot: PlotState, summary: ResultSummary, subjects: Subjects): TableColumn[] {
    return Legend.entries(plot.curves, summary.signals, subjects).flatMap((entry): TableColumn[] => {
      const { signal } = entry;
      if (signal === undefined) {
        return [];
      }
      if (signal.phase === undefined) {
        const column = signal.coded ?? signal.column;
        const own = { title: entry.name, unit: signal.unit, column, own: signal.unit };
        const held = signal.states === undefined ? {} : { states: signal.states, bits: signal.bits ?? 1 };
        return [{ ...own, ...held, kind: "curves", wire: subjects.wire(signal) }];
      }
      const phase = (plot.wrapped ? signal.phase : signal.unwrapped) ?? signal.phase;
      return [
        { title: entry.name, unit: "dB", column: signal.column, kind: "magnitude" as const, own: signal.unit },
        { title: entry.name, unit: "°", column: phase, kind: "phase" as const, own: signal.unit },
      ];
    });
  }

  /** The height of the scrolled content of `rows` rows. */
  public static tall(rows: number): number {
    return Math.min(TALLEST, rows * ROW);
  }

  /** The first row in view when `scrolled` pixels are above a window `high` pixels high over `rows` rows. */
  public static first(scrolled: number, high: number, rows: number): number {
    const room = Table.tall(rows) - high;
    const last = Math.max(0, rows - Math.floor(high / ROW));
    return room <= 0 ? 0 : Math.round(Math.min(1, Math.max(0, scrolled / room)) * last);
  }

  /** How far to scroll to have the row `first` at the top. */
  public static scrolled(first: number, high: number, rows: number): number {
    const last = Math.max(1, rows - Math.floor(high / ROW));
    return (Math.min(first, last) / last) * Math.max(0, Table.tall(rows) - high);
  }

  /** A cell as written on the screen. */
  public static cell(value: number, column: Pick<TableColumn, "unit" | "kind" | "wire" | "states" | "bits">): string {
    const { unit, kind, wire, states, bits } = column;
    if (states !== undefined) {
      return CursorFacts.written(value, unit, states, bits);
    }
    return wire !== undefined && Number.isFinite(value)
      ? NetValue.written(wire, value, "panel")
      : CursorFacts.written(PlotLayout.shown(kind, value), unit);
  }

  /** The text of a copy: a head, then a row for each, every number at full precision, divided by tabs. */
  public static copied(scale: string, columns: readonly TableColumn[], rows: readonly Float64Array[]): string {
    const head = [scale, ...columns.map((column) => `${column.title} (${column.unit})`)];
    const [x = new Float64Array(), ...values] = rows;
    const lines = Array.from(x, (at, place) => {
      const cells = columns.map((column, each) => {
        const value = PlotLayout.shown(column.kind, values[each]?.[place] ?? Number.NaN);
        const held = NetValue.held(column.states, column.bits ?? 1, value);
        if (held !== undefined) {
          return String(held);
        }
        if (value === -Infinity) {
          return "-inf";
        }
        return value === Infinity ? "inf" : String(value);
      });
      return [String(at), ...cells].join("\t");
    });
    return [head.join("\t"), ...lines].join("\n");
  }

  /** How wide the table is: every column as its longest head needs, and no wider than the area. */
  public static width(title: string, unit: string, columns: readonly { title: string; unit: string }[]): string {
    const heads = [{ title, unit }, ...columns].map((column) => column.title.length + column.unit.length + 3);
    return `min(100%, ${String((columns.length + 1) * Math.max(14, ...heads))}ch)`;
  }
}
