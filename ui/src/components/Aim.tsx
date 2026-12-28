import { useView } from "../hooks/useStudio";
import { Geometry } from "../model/Geometry";
import { Reach } from "../model/Reach";
import type { Sheet } from "../model/Sheet";
import { States } from "../model/State";
import { ProbeGlyph } from "./ProbeGlyph";

/** Where a probe can go, while the probe tool is in hand or a current probe is dragged, and what it would read. */
export function Aim(props: { sheet: Sheet }) {
  const tool = useView((state) => state.tool.kind);
  const dragging = useView((state) => state.gesture?.kind === "reprobe");
  const world = useView((state) => state.world);
  const viewport = useView((state) => States.active(state)?.viewport);
  if (tool !== "probe" && !dragging) {
    return null;
  }
  const target = dragging ? undefined : Reach.under(props.sheet, viewport, world);
  return (
    <g className="aim">
      {props.sheet.terminals().map((terminal) => (
        <circle
          key={terminal.id}
          className="probe-ring"
          data-terminal={terminal.id}
          cx={terminal.at[0]}
          cy={terminal.at[1]}
          r={0.45}
        />
      ))}
      {target === undefined ? null : (
        <g className="ghost" data-target={Geometry.key(target.at)}>
          <ProbeGlyph at={target.at} measures={target.measures} name="" caption="" state="" />
        </g>
      )}
    </g>
  );
}
