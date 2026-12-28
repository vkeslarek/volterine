import { useMemo } from "react";

import { useView } from "../hooks/useStudio";
import { Lighting } from "../model/Lighting";
import type { Sheet } from "../model/Sheet";

/** While a wire is in hand: what it joins is lit, what takes a converter or would be
 * flagged wears its mark, the rest is dim. */
export function Targets(props: { sheet: Sheet }) {
  // With a converter offered, the choice is made: nothing else is lit.
  const from = useView((state) =>
    state.tool.kind === "wire" && state.tool.offer === undefined ? state.tool.from : undefined,
  );
  const { sheet } = props;
  const lit = useMemo(() => (from === undefined ? undefined : Lighting.of(sheet, from)), [sheet, from]);
  if (lit === undefined) {
    return null;
  }
  return (
    <g className="targets">
      {lit.wires.map(({ wire, kind }) => (
        <line key={wire.join()} className={`target-wire ${kind}`} x1={wire[0]} y1={wire[1]} x2={wire[2]} y2={wire[3]} />
      ))}
      {lit.terminals.map(({ id, at, kind }) => (
        <g key={id} className={`target ${kind}`} data-terminal={id}>
          <circle cx={at[0]} cy={at[1]} r={kind === "never" ? 0.55 : 0.6} />
          {kind === "converts" || kind === "flagged" ? (
            <text x={at[0]} y={at[1] - 0.75}>
              {kind === "converts" ? "⇄" : "!"}
            </text>
          ) : null}
        </g>
      ))}
    </g>
  );
}
