import { useView } from "../hooks/useStudio";
import { Flags } from "../model/Flags";
import type { Sheet } from "../model/Sheet";
import { States } from "../model/State";

/** Margin of the frame around a marked part, in grid steps. */
const MARGIN = 0.5;

/** The parts and wires a failed run named. */
export function Flagged(props: { sheet: Sheet }) {
  const found = useView((state) => States.active(state)?.found);
  const flags = Flags.of(found, props.sheet.design);
  return (
    <g className="flagged">
      {flags.wires.map((wire) => (
        <line key={wire.join()} x1={wire[0]} y1={wire[1]} x2={wire[2]} y2={wire[3]} />
      ))}
      {flags.parts.map((component) => {
        const [left, top, right, bottom] = props.sheet.catalog.bounds(component);
        return (
          <rect
            key={component.name}
            data-part={component.name}
            x={left - MARGIN}
            y={top - MARGIN}
            width={right - left + 2 * MARGIN}
            height={bottom - top + 2 * MARGIN}
          />
        );
      })}
    </g>
  );
}
