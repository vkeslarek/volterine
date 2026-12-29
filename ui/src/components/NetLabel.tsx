import type { Catalog } from "../model/Catalog";
import type { Label } from "../model/Design";
import { Ink } from "../model/Ink";
import { SymbolStrokes } from "./SymbolStrokes";

/** A net label: its name, or the bar of a supply when the name is one. */
export function NetLabel(props: { catalog: Catalog; label: Label; state: string; token?: string | undefined }) {
  const { catalog, label, state, token } = props;
  const [x, y] = label.at;
  const supply = catalog.data.supplies.find((candidate) => candidate.label === label.name);
  const shape = supply === undefined ? undefined : catalog.symbol(supply.symbol);
  if (supply !== undefined && shape !== undefined) {
    const below = supply.symbol === "supply-down";
    return (
      <g className={`symbol supply ${state}`}>
        <SymbolStrokes shape={shape} orientation={{ turn: 0, mirror: false }} at={label.at} />
        <text className="value middle" x={x} y={below ? y + 2.2 : y - 1.5}>
          {label.name}
        </text>
      </g>
    );
  }
  return (
    <g className={`label ${state}`} style={Ink.of("--ink", token)}>
      <circle cx={x} cy={y} r={0.18} />
      <text x={x + 0.3} y={y - 0.4}>
        {label.name}
      </text>
    </g>
  );
}
