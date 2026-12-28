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
  const [left, top, right, bottom] = catalog.bounds(component);
  const across = right - left >= bottom - top;
  const x = across ? (left + right) / 2 : right + 0.3;
  const y = across ? top - 0.35 : (top + bottom) / 2 - 0.15;
  const lines = Caption.lines(component, catalog);
  return (
    <g className={`symbol placed ${props.state}`} data-name={component.name}>
      <SymbolStrokes shape={shape} orientation={component} at={component.at} />
      <text className={across ? "name middle" : "name"} x={x} y={y}>
        {component.name}
      </text>
      {lines.map((line, place) => (
        <text
          key={place}
          className={across ? "value middle" : "value"}
          x={x}
          y={(across ? bottom + 1 : y + 1.1) + place * 1.1}
        >
          {line}
        </text>
      ))}
    </g>
  );
});
