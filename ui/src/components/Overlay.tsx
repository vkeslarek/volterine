import { useView } from "../hooks/useStudio";
import { Geometry } from "../model/Geometry";
import { Gestures } from "../model/Gesture";
import { Ink } from "../model/Ink";
import { NetTypes } from "../model/NetTypes";
import type { Sheet } from "../model/Sheet";
import { Aim } from "./Aim";
import { Flagged } from "./Flagged";
import { Ghost } from "./Ghost";
import { OfferGhost } from "./OfferGhost";
import { Targets } from "./Targets";

/** What is not yet part of the drawing: what a probe can take, the route being drawn, the selection box and what is in hand. */
export function Overlay(props: { sheet: Sheet }) {
  const tool = useView((state) => state.tool);
  const pointer = useView((state) => state.pointer);
  const gesture = useView((state) => state.gesture);
  const offer = tool.kind === "wire" ? tool.offer : undefined;
  const from = tool.kind === "wire" && offer === undefined ? tool.from : undefined;
  const swapped = tool.kind === "wire" && tool.swapped;
  const legs = from !== undefined && pointer !== undefined ? props.sheet.route(from, pointer, swapped) : [];
  const ink = Ink.of("--ink", from === undefined ? undefined : NetTypes.of(props.sheet).begun(from)?.label);
  const box = gesture?.kind === "box" ? Gestures.box(gesture) : undefined;
  return (
    <g className="overlay">
      <Targets sheet={props.sheet} />
      <Flagged sheet={props.sheet} />
      <Aim sheet={props.sheet} />
      {legs.map((leg) => (
        <line key={leg.join()} className="wire drawing" style={ink} x1={leg[0]} y1={leg[1]} x2={leg[2]} y2={leg[3]} />
      ))}
      {box === undefined ? null : (
        <rect className="rubber" x={box[0]} y={box[1]} width={box[2] - box[0]} height={box[3] - box[1]} />
      )}
      {offer === undefined || offer.over !== props.sheet.design ? null : (
        <OfferGhost sheet={props.sheet} offer={offer} />
      )}
      {tool.kind === "wire" && offer === undefined && pointer !== undefined ? (
        <path
          className="crosshair"
          d={`M${Geometry.key(Geometry.add(pointer, [-0.7, 0]))}h1.4M${Geometry.key(Geometry.add(pointer, [0, -0.7]))}v1.4`}
        />
      ) : null}
      {pointer === undefined ? null : <Ghost sheet={props.sheet} tool={tool} at={pointer} />}
    </g>
  );
}
