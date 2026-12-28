import { useEffect, useRef } from "react";
import uPlot from "uplot";

import { useView } from "../hooks/useStudio";
import type { Scale } from "../model/Answers";
import type { Plot } from "../model/Plotting";
import { PlotOptions } from "../model/PlotOptions";

/** One plot of traces over the scale. */
export function PlotView(props: { plot: Plot; scale: Scale }) {
  const { plot, scale } = props;
  const theme = useView((state) => state.theme);
  const holder = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = holder.current;
    if (element === null) {
      return undefined;
    }
    const options = PlotOptions.of(plot, scale, element);
    const drawn = new uPlot(options, plot.data, element);
    const sizes = new ResizeObserver(() => {
      drawn.setSize({ width: element.clientWidth, height: options.height });
    });
    sizes.observe(element);
    return () => {
      sizes.disconnect();
      drawn.destroy();
    };
  }, [plot, scale, theme]);
  return <div className="plot" ref={holder} />;
}
