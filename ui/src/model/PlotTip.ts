/** The values at the pointer, written beside it over a plot. */

import type uPlot from "uplot";

import type { Scale } from "./Answers";
import { PlotOptions } from "./PlotOptions";
import type { Plot } from "./Plotting";

/** The pixels between the pointer and the text. */
const AWAY = 12;

/** Building the tip of a plot. */
export class PlotTip {
  /** The uPlot plugin that shows the values of `plot` over `scale` at the pointer. */
  public static of(plot: Plot, scale: Scale): uPlot.Plugin {
    const tip = document.createElement("div");
    tip.className = "plot-tip";
    tip.hidden = true;
    return {
      hooks: {
        ready: (drawn: uPlot) => {
          drawn.over.append(tip);
        },
        setCursor: (drawn: uPlot) => {
          PlotTip.follow(tip, drawn, plot, scale);
        },
      },
    };
  }

  /** Writes the values at the pointer and puts the tip beside it, inside the plot. */
  private static follow(tip: HTMLElement, drawn: uPlot, plot: Plot, scale: Scale): void {
    const { idx, left = -1, top = 0 } = drawn.cursor;
    if (idx === null || idx === undefined || left < 0) {
      tip.hidden = true;
      return;
    }
    const values = plot.labels.map((label, place) => {
      const value = drawn.data[place + 1]?.[idx] ?? null;
      return `${label}: ${PlotOptions.shown(value, plot.unit)}`;
    });
    const across = PlotOptions.shown(drawn.data[0][idx] ?? null, scale.unit);
    tip.textContent = [`${scale.name} ${across}`, ...values].join("\n");
    tip.hidden = false;
    const beside = left + AWAY + tip.offsetWidth > drawn.over.clientWidth ? left - AWAY - tip.offsetWidth : left + AWAY;
    tip.style.transform = `translate(${String(Math.max(0, beside))}px, ${String(Math.max(0, top - tip.offsetHeight))}px)`;
  }
}
