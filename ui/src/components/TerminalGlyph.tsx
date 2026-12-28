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
  const common = { className: joined ? "connected" : "terminal", style: Ink.of("--wire", look.line) };
  switch (look.shape) {
    case "circle":
      return <circle {...common} cx={x} cy={y} r={joined ? 0.16 : 0.26} />;
    case "square":
      return joined ? (
        <rect {...common} x={x - 0.22} y={y - 0.22} width={0.44} height={0.44} />
      ) : (
        <rect {...common} x={x - 0.3} y={y - 0.3} width={0.6} height={0.6} />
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
