import type { SymbolShape } from "../model/Catalog";
import { SymbolStrokes } from "./SymbolStrokes";

/** A symbol as a small picture. */
export function SymbolGlyph(props: { shape: SymbolShape }) {
  const [left, top, right, bottom] = props.shape.bounds;
  const size = Math.max(right - left, bottom - top, 4) + 0.6;
  const x = (left + right) / 2 - size / 2;
  const y = (top + bottom) / 2 - size / 2;
  return (
    <svg className="glyph symbol" viewBox={[x, y, size, size].join(" ")} aria-hidden="true">
      <SymbolStrokes shape={props.shape} orientation={{ turn: 0, mirror: false }} at={[0, 0]} />
    </svg>
  );
}
