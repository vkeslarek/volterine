/** A plot held against its data: what is offered without peaks, the limits of the gestures and the view after a change. */

import { Fronts } from "../model/Fronts";
import { useEffect, useMemo } from "react";

import type { PlotState } from "../model/Plot";
import { Peaks, type Spread, type UnitSpread } from "../model/Peaks";
import { PlotLayout, type Frame } from "../model/PlotLayout";
import { PlotViews } from "../model/PlotViews";
import type { ResultSummary } from "../model/ResultAnswers";
import type { Range } from "../plot/AxisScale";
import type { Trace } from "../plot/Trace";
import { useSpreads } from "./usePlot";
import { useCard } from "./useCard";
import { useStudio } from "./useStudio";

/** The spreads of the plot, the ranges offered without peaks and the plot as they make it be drawn. */
export function useOffers(summary: ResultSummary, plot: PlotState, frames: readonly Frame[]) {
  const logarithmic = PlotLayout.across(plot, summary).logarithmic;
  const spreads = useSpreads(summary, frames, logarithmic);
  const units = useMemo(() => Peaks.units(frames, spreads), [frames, spreads]);
  const offers = useMemo(() => Peaks.offers(units, plot.logarithmicY), [units, plot.logarithmicY]);
  const drawn = useMemo(() => PlotViews.effective(plot, offers), [plot, offers]);
  return { spreads, units, offers, drawn };
}

/**
 * The limits of the gestures of a plot, from the whole run as fetched in `small` and measured in `offered`. Once the run
 * has ended and is measured, what was chosen on other data is brought inside them.
 */
export function useLimits(
  summary: ResultSummary,
  frames: readonly Frame[],
  small: ReadonlyMap<number, Trace>,
  offered: {
    spreads: ReadonlyMap<number, Spread>;
    units: Readonly<Record<string, UnitSpread>>;
    offers: Readonly<Record<string, Range>>;
  },
  logarithmicY: readonly string[],
  logarithmicX: boolean,
) {
  const studio = useStudio();
  const card = useCard();
  const { spreads, units, offers } = offered;
  const data = useMemo(
    () => Peaks.extents(summary.reach, logarithmicX, Peaks.widened(units, frames, small), logarithmicY),
    [summary, logarithmicX, units, frames, small, logarithmicY],
  );
  const measured =
    summary.state !== "running" &&
    spreads.size > 0 &&
    PlotLayout.columns(frames).every((column) => spreads.has(column));
  useEffect(() => {
    // Only the plot of this run: another may have come into view since it was drawn.
    const tab = studio.store.tab();
    if (measured && tab !== undefined && Fronts.of(tab.results, summary.analysis)?.run === summary.run) {
      const spans = PlotViews.spans(summary.run, frames);
      studio.results.settle((plot) => PlotViews.settled(plot, data, spans, offers), card);
    }
  }, [studio, card, summary.analysis, summary.run, frames, data, offers, measured]);
  return data;
}
