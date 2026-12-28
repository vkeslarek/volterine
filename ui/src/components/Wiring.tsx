import { memo } from "react";

import { Geometry, type Segment } from "../model/Geometry";
import { Keys, type Selection } from "../model/Keys";
import type { Sheet } from "../model/Sheet";
import { WireSet } from "../model/Wires";
import { SymbolStrokes } from "./SymbolStrokes";

/** The wires, their joints, the grounds and the labels. */
export const Wiring = memo(function Wiring(props: { sheet: Sheet; selection: Selection }) {
  const { sheet, selection } = props;
  const { design, catalog } = sheet;
  const terminals = sheet.terminals().map((terminal) => terminal.at);
  const dots = WireSet.dots(design.wires, terminals);
  const joined = new Set(design.wires.flatMap((wire) => Geometry.ends(wire).map((end) => Geometry.key(end))));
  const open = terminals.filter((at) => !joined.has(Geometry.key(at)));
  const ground = catalog.symbol("ground");
  const chosen = (key: string) => (selection.has(key) ? "selected" : "");
  return (
    <>
      {design.wires.map((wire: Segment) => (
        <line
          key={wire.join()}
          className={`wire ${chosen(Keys.wire(wire))}`}
          x1={wire[0]}
          y1={wire[1]}
          x2={wire[2]}
          y2={wire[3]}
        />
      ))}
      {open.map((at, place) => (
        <circle key={place} className="terminal" cx={at[0]} cy={at[1]} r={0.22} />
      ))}
      {dots.map((at) => (
        <circle key={Geometry.key(at)} className="joint" cx={at[0]} cy={at[1]} r={0.32} />
      ))}
      {ground === undefined
        ? null
        : design.grounds.map((at) => (
            <g key={Geometry.key(at)} className={`symbol ${chosen(Keys.ground(at))}`}>
              <SymbolStrokes shape={ground} orientation={{ turn: 0, mirror: false }} at={at} />
            </g>
          ))}
    </>
  );
});
