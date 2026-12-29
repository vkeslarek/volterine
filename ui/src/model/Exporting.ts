/** Taking results out: the CSV of curves and tables, and the picture of a plot, to a file the person has. */

import type { Backend } from "./Backend";
import type { PlotState } from "./Plot";
import type { Projects } from "./Projects";
import type { ResultSummary, ResultTable, Signal } from "./ResultAnswers";
import { Table } from "./Table";
import type { Subjects } from "./Subjects";

/** One column of a CSV of curves. */
interface Exported {
  readonly title: string;
  readonly column: number;
  /** Whether it holds levels, written as whole numbers. */
  readonly whole: boolean;
  /** Of wires with states, what they can hold and how many they are. */
  readonly states?: readonly string[];
  readonly bits?: number;
}

/** Writing files of results. */
export class Exporting {
  /** The core. */
  private readonly backend: Backend;
  /** For showing refusals. */
  private readonly projects: Projects;

  /** Exports over `backend`. */
  public constructor(backend: Backend, projects: Projects) {
    this.backend = backend;
    this.projects = projects;
  }

  /** The columns of the CSV of a plot: each curve, with its phase beside it when it has one. */
  public static columns(plot: PlotState, summary: ResultSummary, subjects: Subjects): Exported[] {
    return Table.columns(plot, summary, subjects).map(({ title, unit, column, kind, own, states, bits }) => {
      // The file holds what was computed: a magnitude as it is, not in the decibels it is drawn in.
      const [name, said] = kind === "magnitude" ? [`|${title}|`, own] : [title, unit];
      const headed = kind === "phase" ? `phase ${name}` : name;
      const holds = (signal: Signal) => signal.column === column || signal.coded === column;
      const whole = summary.signals.some((signal) => holds(signal) && signal.bits !== undefined);
      const held = states === undefined || bits === undefined ? {} : { states, bits };
      return { title: said === "" ? headed : `${headed} [${said}]`, column, whole, ...held };
    });
  }

  /**
   * Writes the CSV of the curves of a plot, of the range `range` or of the whole run; the file of what is in view has a
   * name of its own.
   */
  public async curves(
    directory: string,
    summary: ResultSummary,
    columns: readonly Exported[],
    range: readonly [number, number] | undefined,
    view: boolean,
  ): Promise<void> {
    const { analysis, run, scale } = summary;
    const { name: called, unit } = scale ?? { name: "x", unit: "" };
    const name = unit === "" ? called : `${called} [${unit}]`;
    // Levels alone are written as their changes; beside curves, a row for each row of them.
    const changes = columns.every((column) => column.whole);
    const asked = { directory, analysis, run, scale: name, columns, ...(changes ? { changes } : {}) };
    const ranged = range === undefined ? asked : { ...asked, from: range[0], to: range[1] };
    await this.projects.attempt(async () => {
      const file = `${analysis}${view ? "-view" : ""}.csv`;
      if (this.backend.chooseFile === undefined) {
        const answer = await this.backend.call("export_csv", ranged);
        Exporting.download(file, new Blob([answer.field("text").text()], { type: "text/csv" }));
        return;
      }
      const path = await this.backend.chooseFile(file);
      if (path !== undefined) {
        await this.backend.call("export_csv", { ...ranged, path });
      }
    });
  }

  /** Writes the table of an analysis as CSV. */
  public async table(name: string, table: ResultTable): Promise<void> {
    const head = table.columns.map(({ title, unit }) => (unit === "" ? title : `${title} [${unit}]`));
    const lines = [head, ...table.rows.map((row) => row.map(String))].map((cells) =>
      cells.map((cell) => Exporting.quoted(cell)).join(","),
    );
    await this.file(`${name}.csv`, new Blob([`${lines.join("\n")}\n`], { type: "text/csv" }));
  }

  /** Writes `content` as the file `name`. */
  public async file(name: string, content: Blob): Promise<void> {
    await this.projects.attempt(async () => {
      if (this.backend.chooseFile === undefined) {
        Exporting.download(name, content);
        return;
      }
      const path = await this.backend.chooseFile(name);
      if (path !== undefined) {
        const data = Array.from(new Uint8Array(await content.arrayBuffer()));
        await this.backend.call("save_file", { path, data });
      }
    });
  }

  /** A cell of a CSV, quoted when it holds what divides cells. */
  private static quoted(cell: string): string {
    return /[",\n]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell;
  }

  /** Has the browser keep `content` as the file `name`. */
  private static download(name: string, content: Blob): void {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(content);
    link.download = name;
    link.click();
    URL.revokeObjectURL(link.href);
  }
}
