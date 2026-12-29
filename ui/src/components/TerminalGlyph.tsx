import { Ink } from "../model/Ink";
import type { Point } from "../model/Geometry";
import type { ConnectionLook } from "../model/NetTypes";

/** The mark at a connection point: the shape of its type, filled where joined and an open ring where not. */
export function TerminalGlyph(props: { at: Point; joined: boolean; look: ConnectionLook }) {
  const {
    at: [x, y],
    joined,
    look,
  } = props;
  const common = { className: `mark ${joined ? "connected" : "terminal"}`, style: Ink.wire(look.type) };
  const half = joined ? 0.22 : 0.3;
  switch (look.shape) {
    case "circle":
      return <circle {...common} cx={x} cy={y} r={joined ? 0.16 : 0.26} />;
    case "square":
      return <rect {...common} x={x - half} y={y - half} width={2 * half} height={2 * half} />;
    case "diamond":
      return (
        <path
          {...common}
          d={`M0 ${String(-half * 1.3)} L${String(half * 1.3)} 0 L0 ${String(half * 1.3)} L${String(-half * 1.3)} 0 Z`}
          transform={`translate(${String(x)} ${String(y)})`}
        />
      );
    case "triangle":
      return (
        <path
          {...common}
          d="M-0.3 -0.32 L0.36 0 L-0.3 0.32 Z"
          transform={`translate(${String(x)} ${String(y)}) rotate(${String(look.pointing)})`}
        />
      );
  }
}
