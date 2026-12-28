/** The options uPlot draws a plot with, in the colours of the theme. */

import type { Options } from "uplot";

import type { Scale } from "./Answers";
import type { Plot } from "./Plotting";
import { Quantity } from "./Quantity";

/** The names of the colours of traces, in their order. */
const TRACES = ["--accent", "--ana", "--dig", "--warn", "--trace-5", "--trace-6"];

/** Building options. */
export class PlotOptions {
  /** The options of `plot` over `scale`, sized to `element` and coloured as it is styled. */
  public static of(plot: Plot, scale: Scale, element: HTMLElement): Options {
    const style = getComputedStyle(element);
    const color = (name: string): string => style.getPropertyValue(name).trim();
    const axis = {
      stroke: color("--muted"),
      grid: { stroke: color("--line"), width: 1 },
      ticks: { stroke: color("--line"), width: 1 },
      font: `11px ${color("--font-mono")}`,
    };
    // A log axis asks for labels at only some of its splits and gives null for the others.
    const short = (values: (number | null)[]): string[] =>
      values.map((value) => (value === null ? "" : Quantity.written(value, "").replace(" ", "")));
    return {
      width: element.clientWidth || 600,
      height: 220,
      scales: { x: PlotOptions.across(scale) },
      axes: [
        { ...axis, values: (_, splits) => short(splits) },
        { ...axis, size: 62, label: plot.unit, labelSize: 16, values: (_, splits) => short(splits) },
      ],
      series: [
        { label: `${scale.name} ${scale.unit}`.trim(), value: (_, value) => PlotOptions.shown(value, scale.unit) },
        ...plot.labels.map((label, place) => ({
          label,
          stroke: color(TRACES[(plot.colors[place] ?? 0) % TRACES.length] ?? "--accent"),
          width: 1.6,
          points: { show: false },
          value: (_: unknown, value: number | null) => PlotOptions.shown(value, plot.unit),
        })),
      ],
      cursor: { drag: { x: true, y: false } },
    };
  }

  /** The horizontal scale: uPlot's distribution 3 is the logarithmic one, an enum it exports only as a type. */
  private static across(scale: Scale): { time: boolean } {
    const across = { time: false };
    if (scale.logarithmic) {
      Reflect.set(across, "distr", 3);
    }
    return across;
  }

  /** A value in the legend. */
  private static shown(value: number | null, unit: string): string {
    if (value === null) {
      return "—";
    }
    return unit === "dB" || unit === "°" ? `${value.toFixed(2)} ${unit}` : Quantity.written(value, unit);
  }
}
