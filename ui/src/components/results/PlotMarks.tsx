import type { Mark } from "../../model/Overlay";

/** The lines of the cursors and markers, each with its name and its dot on the curve. */
export function PlotMarks(props: { marks: readonly Mark[] }) {
  return (
    <>
      {props.marks.map((mark, place) => (
        <g key={`${mark.name} ${String(place)}`} className={`mark ${mark.kind}`} data-mark={mark.name}>
          <line x1={mark.x} x2={mark.x} y1={mark.top} y2={mark.bottom} />
          {mark.dot === undefined ? null : (
            <circle className={`trace-${String(mark.colour % 6)}`} cx={mark.x} cy={mark.dot} r={4} />
          )}
          {mark.lettered ? (
            <text x={mark.x + 4} y={mark.top + 12}>
              {mark.name}
            </text>
          ) : null}
        </g>
      ))}
    </>
  );
}
