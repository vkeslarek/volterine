import { memo } from "react";

import { Geometry } from "../model/Geometry";
import { Keys, type Selection } from "../model/Keys";
import { Readout } from "../model/Readout";
import type { Sheet } from "../model/Sheet";
import { WireSet } from "../model/Wires";
import { SymbolStrokes } from "./SymbolStrokes";

/** The wires, a dot at every connection, an open ring where nothing is joined, and the grounds. */
export const Wiring = memo(function Wiring(props: { sheet: Sheet; selection: Selection }) {
  const { sheet, selection } = props;
  const { design, catalog } = sheet;
  const terminals = sheet.terminals().map((terminal) => terminal.at);
  const dots = WireSet.dots(design.wires, terminals);
  const crossings = WireSet.crossings(design.wires);
  const ends = sheet.connections();
  const ground = catalog.symbol("ground");
  return (
    <>
      {Readout.wires(sheet, selection).map(({ wire, state }) => (
        <path key={wire.join()} className={`wire ${state}`} d={WireSet.stroke(wire, crossings)} />
      ))}
      {ground === undefined
        ? null
        : design.grounds.map((at) => (
            <g key={Geometry.key(at)} className={`symbol ${selection.has(Keys.ground(at)) ? "selected" : ""}`}>
              <SymbolStrokes shape={ground} orientation={{ turn: 0, mirror: false }} at={at} />
            </g>
          ))}
      {ends.map(({ at, joined }) => (
        <circle
          key={Geometry.key(at)}
          className={joined ? "connected" : "terminal"}
          cx={at[0]}
          cy={at[1]}
          r={joined ? 0.16 : 0.26}
        />
      ))}
      {dots.map((at) => (
        <circle key={Geometry.key(at)} className="joint" cx={at[0]} cy={at[1]} r={0.32} />
      ))}
    </>
  );
});
