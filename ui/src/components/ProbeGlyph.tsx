import type { Measures } from "../model/Design";
import type { Point } from "../model/Geometry";
import { Ink } from "../model/Ink";
import type { ProbeKind } from "../model/WireTypes";

/** A probe on its point: a leader, a disc with V or A, and its name. */
export function ProbeGlyph(props: {
  at: Point;
  measures: Measures;
  name: string;
  caption: string;
  state: string;
  /** What a voltage probe reads on its net, when the net has a type. */
  reads?: ProbeKind | undefined;
}) {
  const [x, y] = props.at;
  const reads = props.measures === "voltage" ? props.reads : undefined;
  return (
    <g
      className={`probe ${props.measures} ${props.state}`}
      data-name={props.name}
      style={Ink.of("--ink", reads?.token)}
    >
      <line x1={x} y1={y} x2={x + 0.7} y2={y - 0.9} />
      <circle cx={x + 1} cy={y - 1.25} r={0.65} />
      <text className="letter" x={x + 1} y={y - 0.97}>
        {props.measures === "voltage" ? (reads?.letter ?? "V") : "A"}
      </text>
      <text x={x + 1.9} y={y - 1}>
        {props.caption}
      </text>
    </g>
  );
}
