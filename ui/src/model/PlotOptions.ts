/** The options uPlot draws a plot with, in the colours of the theme. */

import type { Options } from "uplot";

import type { Scale } from "./Answers";
import type { Plot } from "./Plotting";
import { PlotTip } from "./PlotTip";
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
      scales: { x: PlotOptions.across(scale), y: { range: (_, low, high) => PlotOptions.range(low, high) } },
      plugins: [PlotTip.of(plot, scale)],
      axes: [
        { ...axis, values: (_, splits) => short(splits) },
        {
          ...axis,
          size: 62,
          label: plot.unit === "°" ? "phase (°)" : plot.unit,
          labelSize: 16,
          values: (_, splits) => short(splits),
        },
      ],
      series: [
        {
          label: scale.unit === "" ? scale.name : `${scale.name} (${scale.unit})`,
          value: (_, value) => PlotOptions.shown(value, scale.unit),
        },
        ...plot.labels.map((label, place) => ({
          label,
          stroke: color(PlotOptions.trace(plot, place)),
          width: 1.6,
          points: { show: false },
          value: (_: unknown, value: number | null) => PlotOptions.shown(value, plot.unit),
        })),
      ],
      cursor: { drag: { x: true, y: false } },
      legend: { markers: { width: 0, fill: (_, place) => color(PlotOptions.trace(plot, place - 1)) } },
    };
  }

  /**
   * The vertical range of values from `low` to `high`, with room around them. A constant curve, to the noise of the
   * solution, is scaled around its value, and a constant zero from -1 to 1.
   */
  public static range(low: number, high: number): [number, number] {
    const size = Math.max(Math.abs(low), Math.abs(high));
    const flat = high - low <= size * 1e-6 || size < 1e-15;
    const room = flat ? (size < 1e-15 ? 1 : size * 0.1) : (high - low) * 0.08;
    return [low - room, high + room];
  }

  /** The colour name of the trace at `place` of a plot; the scale, before the first, has the muted one. */
  private static trace(plot: Plot, place: number): string {
    const found = plot.colors[place];
    return found === undefined ? "--muted" : (TRACES[found % TRACES.length] ?? "--accent");
  }

  /** The horizontal scale: uPlot's distribution 3 is the logarithmic one, an enum it exports only as a type. */
  private static across(scale: Scale): { time: boolean } {
    const across = { time: false };
    if (scale.logarithmic) {
      Reflect.set(across, "distr", 3);
    }
    return across;
  }

  /** A value as the legend and the pointer show it. */
  public static shown(value: number | null, unit: string): string {
    if (value === null) {
      return "—";
    }
    return unit === "dB" || unit === "°" ? `${value.toFixed(2)} ${unit}` : Quantity.written(value, unit);
  }
}
