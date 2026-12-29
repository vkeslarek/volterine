import { TablePicture } from "../model/TablePicture";

/** The curve of a table of points, or the diagram of a table of states. */
export function GridPicture(props: { picture: string; rows: readonly (readonly string[])[] }) {
  const box = `0 0 ${String(TablePicture.WIDTH)} ${String(TablePicture.HEIGHT)}`;
  if (props.picture === "curve") {
    const points = TablePicture.curve(props.rows);
    return points === undefined ? null : (
      <svg className="table-picture" viewBox={box} role="img" aria-label="Curve of the table">
        <polyline points={points} />
      </svg>
    );
  }
  const { nodes, arrows } = TablePicture.states(props.rows);
  return (
    <svg className="table-picture" viewBox={box} role="img" aria-label="Diagram of the states">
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
  );
}
