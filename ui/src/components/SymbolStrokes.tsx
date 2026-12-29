import type { SymbolShape } from "../model/Catalog";
import { Geometry, type Orientation, type Point } from "../model/Geometry";

/** Which of a symbol is drawn: its strokes, or the words on them. */
export type Layer = "lines" | "letters";

/** A symbol drawn at a place, in grid steps; its letters stay upright however it is turned. */
export function SymbolStrokes(props: {
  shape: SymbolShape;
  orientation: Orientation;
  at: Point;
  layer?: Layer | undefined;
}) {
  const { shape, orientation, at, layer } = props;
  const flip = orientation.mirror ? -1 : 1;
  const frame = `translate(${String(at[0])} ${String(at[1])}) rotate(${String(orientation.turn * 90)}) scale(${String(flip)} 1)`;
  return (
    <>
      <g transform={frame}>
        {(layer === "letters" ? [] : shape.draw).map((stroke, place) => {
          switch (stroke.kind) {
            case "line":
            case "dashed": {
              const [x1, y1, x2, y2] = stroke.ends;
              return <line key={place} className={stroke.kind} x1={x1} y1={y1} x2={x2} y2={y2} />;
            }
            case "path":
            case "fill":
              return <path key={place} className={stroke.kind} d={stroke.data} />;
            case "circle":
              return <circle key={place} cx={stroke.centre[0]} cy={stroke.centre[1]} r={stroke.radius} />;
            case "text":
            case "label":
            case "upright":
              return null;
          }
        })}
      </g>
      {(layer === "lines" ? [] : shape.draw).map((stroke, place) => {
        if (stroke.kind !== "text" && stroke.kind !== "label" && stroke.kind !== "upright") {
          return null;
        }
        const [x, y] = Geometry.placed(stroke.at, orientation, at);
        return stroke.kind === "upright" ? (
          <path key={place} className="path" d={stroke.data} transform={`translate(${String(x)} ${String(y)})`} />
        ) : (
          <text key={place} className={stroke.kind} x={x} y={y} dy="0.35em">
            {stroke.text}
          </text>
        );
      })}
    </>
  );
}
