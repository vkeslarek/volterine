import { REACTANCES, Reflections, RESISTANCES } from "../../plot/Reflection";

/** The lines behind a Smith chart, kept inside the unit circle. */
export function SmithGrid() {
  return (
    <g className="chart-grid">
      <clipPath id="smith-disc">
        <circle cx={0} cy={0} r={1} />
      </clipPath>
      <g clipPath="url(#smith-disc)">
        {RESISTANCES.map((times) => {
          const { re, radius } = Reflections.resistanceCircle(times);
          return <circle key={times} cx={re} cy={0} r={radius} />;
        })}
        {REACTANCES.flatMap((times) =>
          Reflections.reactanceCircles(times).map((circle) => (
            <circle key={`${String(times)} ${String(circle.im)}`} cx={circle.re} cy={-circle.im} r={circle.radius} />
          )),
        )}
      </g>
      <line x1={-1} y1={0} x2={1} y2={0} />
    </g>
  );
}

/** The circles of magnitude and the spokes of angle of a polar plot. */
export function PolarGrid() {
  return (
    <g className="chart-grid">
      {[0.25, 0.5, 0.75].map((radius) => (
        <circle key={radius} cx={0} cy={0} r={radius} />
      ))}
      {[0, 30, 60, 90, 120, 150].map((degrees) => {
        const { re, im } = Reflections.of(1, degrees);
        return <line key={degrees} x1={-re} y1={im} x2={re} y2={-im} />;
      })}
    </g>
  );
}
