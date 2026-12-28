import type { SymbolShape } from "../model/Catalog";
import { SymbolGlyph } from "./SymbolGlyph";

/** One part of the palette: taken by a press, so that it can be clicked or dragged. */
export function PartEntry(props: {
  title: string;
  /** What its tooltip adds to the title. */
  help?: string | undefined;
  shape: SymbolShape | undefined;
  active: boolean;
  take: () => void;
}) {
  const tooltip = props.help === undefined ? props.title : `${props.title}. ${props.help}`;
  return (
    <button type="button" className="part" aria-pressed={props.active} title={tooltip} onPointerDown={props.take}>
      {props.shape === undefined ? null : <SymbolGlyph shape={props.shape} />}
      <span>{props.title}</span>
    </button>
  );
}
