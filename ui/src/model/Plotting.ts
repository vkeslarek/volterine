/** The plots of a run: one for each unit, with the traces of that unit. */

import type { RunReport } from "./Answers";

/** One plot. */
export interface Plot {
  readonly unit: string;
  readonly labels: readonly string[];
  /** The scale followed by one list of values per label. */
  readonly data: [number[], ...(number | null)[][]];
  /** The place of each trace among all of the run, which gives it its colour. */
  readonly colors: readonly number[];
}

/** Grouping traces into plots. */
export class Plotting {
  /** The plots of a report: values by unit, then the phases of an AC sweep. */
  public static plots(report: RunReport): Plot[] {
    const scale = report.scale?.values;
    if (scale === undefined) {
      return [];
    }
    const units = [...new Set(report.traces.map((trace) => trace.unit))];
    const plots = units.map((unit): Plot => {
      const traces = report.traces.map((trace, place) => ({ trace, place })).filter((each) => each.trace.unit === unit);
      return {
        unit,
        labels: traces.map((each) => each.trace.name),
        data: [[...scale], ...traces.map((each) => [...each.trace.values])],
        colors: traces.map((each) => each.place),
      };
    });
    const phased = report.traces
      .map((trace, place) => ({ name: trace.name, degrees: trace.degrees, place }))
      .flatMap((each) => (each.degrees === undefined ? [] : [{ ...each, degrees: each.degrees }]));
    if (phased.length > 0) {
      plots.push({
        unit: "°",
        labels: phased.map((each) => each.name),
        data: [[...scale], ...phased.map((each) => [...each.degrees])],
        colors: phased.map((each) => each.place),
      });
    }
    return plots;
  }
}
