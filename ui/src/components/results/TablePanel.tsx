import { ResultCells } from "../../model/ResultCells";
import type { ResultTable } from "../../model/ResultAnswers";

/** The table of an analysis: the noise of each part, poles and zeros, a transfer function or a sensitivity. */
export function TablePanel(props: { table: ResultTable }) {
  const { columns, rows } = props.table;
  return (
    <div className="table-view">
      <table className="readings">
        <thead>
          <tr>
            {columns.map((column, place) => (
              <th key={place}>{column.unit === "" ? column.title : `${column.title} (${column.unit})`}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, place) => (
            <tr key={place} className={row.includes("unstable") ? "fault-item" : undefined}>
              {row.map((value, each) => (
                <td key={each}>{ResultCells.written(value, columns[each]?.unit ?? "")}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
