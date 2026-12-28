import { Peaks, type EdgeMark } from "../../model/Peaks";

/** Small arrows at the edges of the panes where curves go beyond them; the value is told on hover. */
export function EdgeMarks(props: { marks: readonly EdgeMark[] }) {
  return (
    <>
      {props.marks.map((mark, place) => (
        <path
          key={place}
          className="edge-mark"
          role="img"
          aria-label={mark.words}
          style={{ fill: mark.colour }}
          d={Peaks.arrow(mark)}
        >
          <title>{mark.words}</title>
        </path>
      ))}
    </>
  );
}
