import { useEffect, useMemo, useState, type PointerEvent } from "react";

import { useStudio, useView } from "../../hooks/useStudio";
import { Reflections, type Gamma } from "../../plot/Reflection";
import { Quantity } from "../../model/Quantity";
import type { ResultSummary, Signal } from "../../model/ResultAnswers";
import { Scattering } from "../../model/Scattering";
import { PolarGrid, SmithGrid } from "./ChartGrids";

/** The kinds of chart. */
type Kind = "smith" | "polar";

/** A reflection over frequency. */
interface Trajectory {
  readonly name: string;
  readonly reference: number;
  readonly points: readonly Gamma[];
  readonly magnitudes: Float64Array;
  readonly degrees: Float64Array;
  readonly frequencies: Float64Array;
}

/** A point of a trajectory. */
interface Spot {
  readonly trajectory: number;
  readonly place: number;
}

/** Half the side of the picture, where the unit circle has radius 1. */
const EDGE = 1.12;

/** The reflections of an S-parameter result on a Smith chart or a polar plot, with a cursor that reads them. */
export function ReflectionChart(props: { summary: ResultSummary }) {
  const studio = useStudio();
  const { summary } = props;
  const directory = useView((state) => state.active);
  const [kind, setKind] = useState<Kind>("smith");
  const [held, setHeld] = useState<readonly Trajectory[]>([]);
  const [pointed, setPointed] = useState<Spot | undefined>(undefined);
  const [pinned, setPinned] = useState<Spot | undefined>(undefined);
  const reflections = useMemo(
    () =>
      summary.signals.flatMap((signal: Signal) => {
        const port = Scattering.reflected(signal.name);
        return port === undefined ? [] : [{ signal, port }];
      }),
    [summary],
  );
  useEffect(() => {
    let left = false;
    const columns = reflections.flatMap(({ signal }) =>
      signal.phase === undefined ? [] : [signal.column, signal.phase],
    );
    void studio.results.rows(directory, summary, columns, 0, summary.rows).then((rows) => {
      if (left) {
        return;
      }
      const none = new Float64Array();
      const [frequencies = none] = rows;
      setHeld(
        reflections.map(({ signal, port }, place) => {
          const magnitudes = rows[1 + place * 2] ?? none;
          const degrees = rows[2 + place * 2] ?? none;
          const points = Array.from(magnitudes, (size, row) => Reflections.of(size, degrees[row] ?? 0));
          return {
            name: signal.name,
            reference: summary.references[port] ?? 50,
            points,
            magnitudes,
            degrees,
            frequencies,
          };
        }),
      );
    });
    return () => {
      left = true;
    };
  }, [studio, directory, summary, reflections]);

  const spotAt = (event: PointerEvent<SVGSVGElement>): Spot | undefined => {
    const matrix = event.currentTarget.getScreenCTM();
    if (matrix === null) {
      return undefined;
    }
    const at = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return Reflections.nearest(
      held.map((each) => each.points),
      { re: at.x, im: -at.y },
    );
  };
  const spot = pinned ?? pointed;
  const trajectory = spot === undefined ? undefined : held[spot.trajectory];
  const point = spot === undefined ? undefined : trajectory?.points[spot.place];
  const impedance =
    point === undefined || trajectory === undefined ? undefined : Reflections.impedance(point, trajectory.reference);
  return (
    <figure className="reflection-chart">
      <div className="segmented" role="radiogroup" aria-label="Chart of reflections">
        {(["smith", "polar"] as const).map((each) => (
          <button
            key={each}
            type="button"
            role="radio"
            aria-checked={kind === each}
            onClick={() => {
              setKind(each);
            }}
          >
            {each === "smith" ? "Smith" : "Polar"}
          </button>
        ))}
      </div>
      <svg
        viewBox={`${String(-EDGE)} ${String(-EDGE)} ${String(2 * EDGE)} ${String(2 * EDGE)}`}
        role="img"
        aria-label={kind === "smith" ? "Smith chart" : "Polar plot"}
        onPointerMove={(event) => {
          setPointed(spotAt(event));
        }}
        onPointerLeave={() => {
          setPointed(undefined);
        }}
        onPointerDown={(event) => {
          const next = spotAt(event);
          setPinned(pinned === undefined ? next : undefined);
        }}
      >
        {kind === "smith" ? <SmithGrid /> : <PolarGrid />}
        <circle cx={0} cy={0} r={1} className="chart-edge" />
        {held.map((each, place) => (
          <polyline
            key={each.name}
            className={`trajectory series-${String(place % 4)}${place % 2 === 1 ? " dashed" : ""}`}
            points={each.points.map(({ re, im }) => `${String(re)},${String(-im)}`).join(" ")}
          />
        ))}
        {held.map((each, place) => {
          const [start] = each.points;
          return start === undefined ? null : (
            <circle
              key={each.name}
              cx={start.re}
              cy={-start.im}
              r={0.018}
              className={`dot series-${String(place % 4)}`}
            />
          );
        })}
        {point === undefined ? null : <circle cx={point.re} cy={-point.im} r={0.035} className="chart-cursor" />}
      </svg>
      <ul className="chart-legend">
        {held.map((each, place) => (
          <li key={each.name} className={`series-${String(place % 4)}${place % 2 === 1 ? " dashed" : ""}`}>
            {each.name}
          </li>
        ))}
        <li className="hint">dot: lowest frequency</li>
      </ul>
      <figcaption className="mono" aria-live="polite">
        {spot === undefined || trajectory === undefined || impedance === undefined ? (
          <span className="hint">Point at a curve; press to hold the cursor.</span>
        ) : (
          <>
            {trajectory.name} at {Quantity.written(trajectory.frequencies[spot.place] ?? 0, "Hz")}
            <br />
            magnitude {(trajectory.magnitudes[spot.place] ?? 0).toPrecision(4)}, angle{" "}
            {(trajectory.degrees[spot.place] ?? 0).toFixed(1)}°
            {kind === "smith" ? (
              <>
                <br />Z = {Quantity.written(impedance.resistance, "")}
                {impedance.reactance < 0 ? " − j" : " + j"}
                {Quantity.written(Math.abs(impedance.reactance), "")} Ω (reference {String(trajectory.reference)} Ω)
              </>
            ) : null}
          </>
        )}
      </figcaption>
    </figure>
  );
}
