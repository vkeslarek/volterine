import { useView } from "../hooks/useStudio";
import { Flags } from "../model/Flags";
import type { Sheet } from "../model/Sheet";
import { States } from "../model/State";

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
        const [left, top, right, bottom] = Flags.frame(props.sheet, component);
        return (
          <rect
            key={component.name}
            data-part={component.name}
            x={left}
            y={top}
            width={right - left}
            height={bottom - top}
          />
        );
      })}
    </g>
  );
}
