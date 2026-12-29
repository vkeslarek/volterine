import { TablePicture } from "../model/TablePicture";

/** The curve of a table of points, or the diagram of a table of states, which scrolls where it is large. */
export function GridPicture(props: { picture: string; rows: readonly (readonly string[])[]; between: string }) {
  if (props.picture === "curve") {
    const points = TablePicture.curve(props.rows, props.between);
    const box = `0 0 ${String(TablePicture.WIDTH)} ${String(TablePicture.HEIGHT)}`;
    return points === undefined ? null : (
      <svg className="table-picture" viewBox={box} role="img" aria-label="Curve of the table">
        <polyline points={points} />
      </svg>
    );
  }
  const { nodes, arrows, width, height } = TablePicture.states(props.rows);
  // A larger one is drawn at its own size and scrolled; a small one fills the panel.
  const large = width > TablePicture.WIDTH;
  return (
    <div className="picture-scroll">
      <svg
        className="table-picture"
        style={large ? { width, height } : undefined}
        viewBox={`0 0 ${String(width)} ${String(height)}`}
        role="img"
        aria-label="Diagram of the states"
      >
        <defs>
          <marker id="state-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M0 0 L8 4 L0 8 Z" />
          </marker>
        </defs>
        {arrows.map((arrow) => (
          <g key={arrow.data}>
            <path d={arrow.data} markerEnd="url(#state-arrow)" />
            <text x={arrow.at[0]} y={arrow.at[1]}>
              {arrow.text}
            </text>
          </g>
        ))}
        {nodes.map((node) => (
          <g key={node.text}>
            <circle cx={node.at[0]} cy={node.at[1]} r="11" />
            {node.final ? <circle cx={node.at[0]} cy={node.at[1]} r="14" aria-label="final state" /> : null}
            <text x={node.at[0]} y={node.at[1] + 3}>
              {node.text}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
