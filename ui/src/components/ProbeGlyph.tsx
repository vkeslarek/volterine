import type { Measures } from "../model/Design";
import type { Point } from "../model/Geometry";

/** A probe on its point: a leader, a disc with V or A, and its name. */
export function ProbeGlyph(props: { at: Point; measures: Measures; name: string; caption: string; state: string }) {
  const [x, y] = props.at;
  return (
    <g className={`probe ${props.measures} ${props.state}`} data-name={props.name}>
      <line x1={x} y1={y} x2={x + 0.7} y2={y - 0.9} />
      <circle cx={x + 1} cy={y - 1.25} r={0.65} />
      <text className="letter" x={x + 1} y={y - 0.97}>
        {props.measures === "voltage" ? "V" : "A"}
      </text>
      <text x={x + 1.9} y={y - 1}>
        {props.caption}
      </text>
    </g>
  );
}
