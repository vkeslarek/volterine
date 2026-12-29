import { Statistical, type Histogram } from "../../model/Statistics";

/** The bars of a histogram, with the ends of its levels and its greatest share. */
export function HistogramChart(props: { histogram: Histogram; colour: number; low: string; high: string }) {
  const { histogram } = props;
  return (
    <figure className="statistics">
      <span className="statistics-top mono">{Statistical.greatest(histogram)} of the scale</span>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Histogram">
        {Statistical.bars(histogram).map((bar) => (
          <rect key={bar.x} className={`bar trace-${String(props.colour % 6)}`} {...bar} />
        ))}
      </svg>
      <figcaption className="mono">
        <span>{props.low}</span>
        <span>{histogram.gaps > 0 ? `${(histogram.gaps * 100).toPrecision(2)} % without a value` : ""}</span>
        <span>{props.high}</span>
      </figcaption>
    </figure>
  );
}
