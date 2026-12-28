import { memo } from "react";

import { Caption } from "../model/Caption";
import type { Catalog } from "../model/Catalog";
import type { Component } from "../model/Design";
import { SymbolStrokes } from "./SymbolStrokes";

/** One placed component: its symbol, name and main value. */
export const PlacedPart = memo(function PlacedPart(props: { catalog: Catalog; component: Component; state: string }) {
  const { catalog, component } = props;
  const part = catalog.part(component.part);
  const shape = catalog.symbolOf(component);
  if (part === undefined || shape === undefined) {
    return null;
  }
  const box = catalog.bounds(component);
  const { over, at } = Caption.place(
    box,
    catalog.terminals(component).map((terminal) => terminal.at),
  );
  const [x, y] = at;
  const lines = Caption.lines(component, catalog);
  return (
    <g className={`symbol placed ${props.state}`} data-name={component.name}>
      <SymbolStrokes shape={shape} orientation={component} at={component.at} />
      <text className={over ? "name middle" : "name"} x={x} y={y}>
        {component.name}
      </text>
      {lines.map((line, place) => (
        <text
          key={place}
          className={over ? "value middle" : "value"}
          x={x}
          y={(over ? box[3] + 1 : y + 1.1) + place * 1.1}
        >
          {line}
        </text>
      ))}
    </g>
  );
});
