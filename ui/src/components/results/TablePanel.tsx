import { Download } from "lucide-react";

import { useStudio } from "../../hooks/useStudio";
import { ResultCells } from "../../model/ResultCells";
import type { ResultTable } from "../../model/ResultAnswers";

/** The table of an analysis: the noise of each part, poles and zeros, a transfer function or a sensitivity. */
export function TablePanel(props: { table: ResultTable; name: string }) {
  const studio = useStudio();
  const { heads, rows } = ResultCells.read(props.table);
  return (
    <div className="table-view">
      <div className="table-out">
        <button
          type="button"
          className="tool"
          title={`Export the ${props.name} table`}
          onClick={() => {
            void studio.exporting.table(props.name, props.table);
          }}
        >
          <Download size={14} />
          Export
        </button>
      </div>
      <table className="readings analysis">
        <thead>
          <tr>
            {heads.map((head, place) => (
              <th key={place}>{head}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, place) => (
            <tr key={place} className={row.includes("unstable") ? "fault-item" : undefined}>
              {row.map((value, each) => (
                <td key={each}>{value}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
