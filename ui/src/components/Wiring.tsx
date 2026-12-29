import { Fragment, memo } from "react";

import { Geometry } from "../model/Geometry";
import { Ink } from "../model/Ink";
import { Keys, type Selection } from "../model/Keys";
import { OpenPins } from "../model/OpenPins";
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
  const dots = sheet.joints();
  const crossings = sheet.crossings();
  const ends = sheet.connections();
  const types = NetTypes.of(sheet);
  const ground = catalog.symbol("ground");
  // A pin that nothing wires has a mark of its own.
  const wired = OpenPins.wired(sheet);
  const open = new Set(
    sheet
      .terminals()
      .map((terminal) => Geometry.key(terminal.at))
      .filter((key) => !wired.has(key)),
  );
  return (
    <>
      {Readout.wires(sheet, selection).map(({ wire, state, type, width }) => {
        const d = WireSet.stroke(wire, crossings);
        return (
          <Fragment key={wire.join()}>
            <path className={`wire ${state}`} style={Ink.wire(type, width)} d={d} />
            {type?.double === true ? <path className="wire-core" style={Ink.wire(type, width)} d={d} /> : null}
          </Fragment>
        );
      })}
      {Readout.buses(sheet).map(({ at, width, type }) => (
        <text key={Geometry.key(at)} className="bus-width" style={Ink.wire(type)} x={at[0]} y={at[1]} dy="0.35em">
          {width}
        </text>
      ))}
      {ground === undefined
        ? null
        : design.grounds.map((at) => (
            <g key={Geometry.key(at)} className={`symbol ${selection.has(Keys.ground(at)) ? "selected" : ""}`}>
              <SymbolStrokes shape={ground} orientation={{ turn: 0, mirror: false }} at={at} />
            </g>
          ))}
      {ends
        .filter(({ at }) => !open.has(Geometry.key(at)))
        .map(({ at, joined }) => (
          <TerminalGlyph key={Geometry.key(at)} at={at} joined={joined} look={types.look(at)} />
        ))}
      {dots.map((at) => (
        <circle
          key={Geometry.key(at)}
          className="joint"
          style={Ink.wire(types.at(at))}
          cx={at[0]}
          cy={at[1]}
          r={0.32}
        />
      ))}
    </>
  );
});
