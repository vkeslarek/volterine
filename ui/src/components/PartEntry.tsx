import type { SymbolShape } from "../model/Catalog";
import { SymbolGlyph } from "./SymbolGlyph";

/** One part of the palette: taken by a press, so that it can be clicked or dragged. */
export function PartEntry(props: { title: string; shape: SymbolShape | undefined; active: boolean; take: () => void }) {
  return (
    <button type="button" className="part" aria-pressed={props.active} title={props.title} onPointerDown={props.take}>
      {props.shape === undefined ? null : <SymbolGlyph shape={props.shape} />}
      <span>{props.title}</span>
    </button>
  );
}
