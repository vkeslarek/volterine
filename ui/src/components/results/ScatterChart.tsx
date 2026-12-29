import { Quantity } from "../../model/Quantity";
import { Statistical, type Scatter } from "../../model/Statistics";

/** The points of one curve against another, their least squares line and what it says. */
export function ScatterChart(props: { scatter: Scatter; colour: number; units: readonly [string, string] }) {
  const { scatter, units } = props;
  const cloud = Statistical.cloud(scatter);
  const { line } = scatter;
  return (
    <figure className="statistics">
      <span className="statistics-top mono">
        {Quantity.written(cloud.y[1], units[1])}
        {line === undefined ? "" : ` · slope ${line.slope.toPrecision(4)}`}
        {line === undefined ? "" : ` · at zero ${Quantity.written(line.intercept, units[1])}`}
        {line?.correlation === undefined ? "" : ` · r ${line.correlation.toFixed(3)}`}
        {scatter.points > scatter.x.length ? ` · ${String(scatter.x.length)} of ${String(scatter.points)} points` : ""}
      </span>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Scatter">
        <path className={`dots trace-${String(props.colour % 6)}`} d={cloud.dots} />
        {cloud.line === undefined ? null : <line className="fit" {...cloud.line} />}
      </svg>
      <figcaption className="mono">
        <span>{Quantity.written(cloud.x[0], units[0])}</span>
        <span>{Quantity.written(cloud.y[0], units[1])} at the foot</span>
        <span>{Quantity.written(cloud.x[1], units[0])}</span>
      </figcaption>
    </figure>
  );
}
