import { useState } from "react";

import { RootPlane, type Root } from "../../plot/RootPlane";
import { Quantity } from "../../model/Quantity";
import { ResultCells } from "../../model/ResultCells";
import type { ResultTable } from "../../model/ResultAnswers";

/** The side of the picture in its own units. */
const SIZE = 320;

/** Poles as crosses and zeros as circles on the complex plane. */
export function PoleZeroMap(props: { table: ResultTable }) {
  const found = ResultCells.roots(props.table);
  const plane = new RootPlane(found);
  const [pointed, setPointed] = useState<Root | undefined>(undefined);
  const half = SIZE / 2;
  const reach = Quantity.written(plane.reach, "");
  return (
    <figure className="root-map">
      <svg viewBox={`-30 -20 ${String(SIZE + 60)} ${String(SIZE + 44)}`} role="img" aria-label="Poles and zeros">
        <rect x={0} y={0} width={half} height={SIZE} className="root-left" />
        <line x1={0} y1={half} x2={SIZE} y2={half} className="chart-axis" />
        <line x1={half} y1={0} x2={half} y2={SIZE} className="chart-axis" />
        <rect x={0} y={0} width={SIZE} height={SIZE} className="chart-edge" />
        <text x={0} y={SIZE + 16} textAnchor="middle">
          −{reach}
        </text>
        <text x={SIZE} y={SIZE + 16} textAnchor="middle">
          {reach}
        </text>
        <text x={half} y={-6} textAnchor="middle">
          imaginary (rad/s), to {reach}
        </text>
        <text x={half} y={SIZE + 16} textAnchor="middle">
          real (rad/s)
        </text>
        {found.map((root, place) => {
          const [x, y] = plane.place(root, SIZE);
          const mark = root.kind === "pole" && root.re > 0 ? "root unstable" : "root";
          return (
            <g
              key={place}
              className={mark}
              onPointerEnter={() => {
                setPointed(root);
              }}
              onPointerLeave={() => {
                setPointed(undefined);
              }}
            >
              <title>{ResultCells.root(root)}</title>
              <circle cx={x} cy={y} r={9} className="root-hit" />
              {root.kind === "pole" ? (
                <path d={`M${String(x - 5)} ${String(y - 5)}l10 10M${String(x + 5)} ${String(y - 5)}l-10 10`} />
              ) : (
                <circle cx={x} cy={y} r={5.5} />
              )}
            </g>
          );
        })}
      </svg>
      <figcaption className="hint">
        {pointed === undefined ? "× pole · ○ zero · the shaded half is stable" : ResultCells.root(pointed)}
      </figcaption>
    </figure>
  );
}
