import { useMemo } from "react";

import { useView } from "../hooks/useStudio";
import { Geometry } from "../model/Geometry";
import { Gestures } from "../model/Gesture";
import type { Sheet } from "../model/Sheet";
import { Ghost } from "./Ghost";

/** What is not yet part of the drawing: faults, the route being drawn, the selection box and what is in hand. */
export function Overlay(props: { sheet: Sheet }) {
  const tool = useView((state) => state.tool);
  const pointer = useView((state) => state.pointer);
  const gesture = useView((state) => state.gesture);
  const issues = useView((state) => state.tabs.find((tab) => tab.directory === state.active)?.issues);
  const open = useMemo(() => props.sheet.openTerminals(), [props.sheet]);
  const from = tool.kind === "wire" ? tool.from : undefined;
  const swapped = tool.kind === "wire" && tool.swapped;
  const legs = from !== undefined && pointer !== undefined ? props.sheet.route(from, pointer, swapped) : [];
  const box = gesture?.kind === "box" ? Gestures.box(gesture) : undefined;
  return (
    <g className="overlay">
      {issues?.map((issue, place) =>
        issue.at === undefined || open.has(Geometry.key(issue.at)) ? null : (
          <circle key={place} className="fault" cx={issue.at[0]} cy={issue.at[1]} r={0.7}>
            <title>{issue.message}</title>
          </circle>
        ),
      )}
      {legs.map((leg) => (
        <line key={leg.join()} className="wire drawing" x1={leg[0]} y1={leg[1]} x2={leg[2]} y2={leg[3]} />
      ))}
      {box === undefined ? null : (
        <rect className="rubber" x={box[0]} y={box[1]} width={box[2] - box[0]} height={box[3] - box[1]} />
      )}
      {tool.kind === "wire" && pointer !== undefined ? (
        <path
          className="crosshair"
          d={`M${Geometry.key(Geometry.add(pointer, [-0.7, 0]))}h1.4M${Geometry.key(Geometry.add(pointer, [0, -0.7]))}v1.4`}
        />
      ) : null}
      {pointer === undefined ? null : <Ghost sheet={props.sheet} tool={tool} at={pointer} />}
    </g>
  );
}
