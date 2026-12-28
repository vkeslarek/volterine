import { memo } from "react";

import type { Label, Probe } from "../model/Design";
import type { Point } from "../model/Geometry";
import { Keys, type Selection } from "../model/Keys";
import { Readout } from "../model/Readout";
import type { Sheet } from "../model/Sheet";
import { NetLabel } from "./NetLabel";

/** The net labels and the probes. */
export const Marks = memo(function Marks(props: { sheet: Sheet; selection: Selection }) {
  const { sheet, selection } = props;
  const chosen = (key: string) => (selection.has(key) ? "selected" : "");
  return (
    <>
      {sheet.design.labels.map((label: Label) => (
        <NetLabel key={Keys.label(label)} catalog={sheet.catalog} label={label} state={chosen(Keys.label(label))} />
      ))}
      {sheet.design.probes.map((probe: Probe) => {
        const at: Point | undefined = sheet.probeAt(probe);
        if (at === undefined) {
          return null;
        }
        const kind = probe.measures === "voltage" ? "probe voltage" : "probe current";
        return (
          <g key={probe.name} className={`${kind} ${chosen(Keys.probe(probe))}`} data-name={probe.name}>
            <line x1={at[0]} y1={at[1]} x2={at[0] + 0.7} y2={at[1] - 0.9} />
            <circle cx={at[0] + 1} cy={at[1] - 1.25} r={0.65} />
            <text className="letter" x={at[0] + 1} y={at[1] - 0.97}>
              {probe.measures === "voltage" ? "V" : "A"}
            </text>
            <text x={at[0] + 1.9} y={at[1] - 1}>
              {Readout.isOnGround(sheet, probe) ? `${probe.name}: 0 V` : probe.name}
            </text>
          </g>
        );
      })}
    </>
  );
});
