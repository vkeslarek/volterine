import { Peaks, type EdgeMark } from "../../model/Peaks";

/** Small arrows at the edges of the panes where curves go beyond them; the value is told on hover. */
export function EdgeMarks(props: { marks: readonly EdgeMark[] }) {
  return (
    <>
      {props.marks.map((mark, place) => (
        <g key={place} className="edge-mark" role="img" aria-label={mark.words} style={{ fill: mark.colour }}>
          <title>{mark.words}</title>
          <path d={Peaks.arrow(mark)} />
          {mark.count > 1 ? <text {...Peaks.counted(mark)}>{mark.count}</text> : null}
        </g>
      ))}
    </>
  );
}
