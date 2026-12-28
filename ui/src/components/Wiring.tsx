import { memo } from "react";

import { Geometry } from "../model/Geometry";
import { Ink } from "../model/Ink";
import { Keys, type Selection } from "../model/Keys";
import { NetTypes } from "../model/NetTypes";
import { Readout } from "../model/Readout";
import type { Sheet } from "../model/Sheet";
import { WireSet } from "../model/Wires";
import { SymbolStrokes } from "./SymbolStrokes";
import { TerminalGlyph } from "./TerminalGlyph";

/** The wires, a dot at every connection, an open ring where nothing is joined, and the grounds. */
export const Wiring = memo(function Wiring(props: { sheet: Sheet; selection: Selection }) {
  const { sheet, selection } = props;
  const { design, catalog } = sheet;
  const terminals = sheet.terminals().map((terminal) => terminal.at);
  const dots = WireSet.dots(design.wires, terminals);
  const crossings = WireSet.crossings(design.wires);
  const ends = sheet.connections();
  const types = NetTypes.of(sheet);
  const ground = catalog.symbol("ground");
  return (
    <>
      {Readout.wires(sheet, selection).map(({ wire, state, line }) => (
        <path
          key={wire.join()}
          className={`wire ${state}`}
          style={Ink.of("--wire", line)}
          d={WireSet.stroke(wire, crossings)}
        />
      ))}
      {ground === undefined
        ? null
        : design.grounds.map((at) => (
            <g key={Geometry.key(at)} className={`symbol ${selection.has(Keys.ground(at)) ? "selected" : ""}`}>
              <SymbolStrokes shape={ground} orientation={{ turn: 0, mirror: false }} at={at} />
            </g>
          ))}
      {ends.map(({ at, joined }) => (
        <TerminalGlyph key={Geometry.key(at)} at={at} joined={joined} look={types.look(at)} />
      ))}
      {dots.map((at) => (
        <circle
          key={Geometry.key(at)}
          className="joint"
          style={Ink.of("--wire", types.at(at)?.line)}
          cx={at[0]}
          cy={at[1]}
          r={0.32}
        />
      ))}
    </>
  );
});
