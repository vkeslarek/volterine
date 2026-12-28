import { useEffect, useMemo, useRef, useState } from "react";

import { useSize } from "../../hooks/usePlot";
import { useRows } from "../../hooks/useRows";
import { useStudio } from "../../hooks/useStudio";
import type { PlotState } from "../../model/Plot";
import type { ResultSummary } from "../../model/ResultAnswers";
import { CursorFacts } from "../../model/Readings";
import { ROW, Table } from "../../model/Table";

/** Every row of a result, fetched as it is scrolled to; a press and a Shift press select rows, Ctrl+C copies them. */
export function TableView(props: { summary: ResultSummary; plot: PlotState }) {
  const studio = useStudio();
  const { summary, plot } = props;
  const holder = useRef<HTMLDivElement>(null);
  const [, height] = useSize(holder);
  const [first, setFirst] = useState(0);
  const [chosen, setChosen] = useState<readonly [number, number] | undefined>(undefined);
  const columns = useMemo(() => Table.columns(plot, summary), [plot, summary]);
  const count = Math.ceil(height / ROW) + 1;
  const page = useRows(summary, columns, first, count);
  const unit = summary.scale?.unit ?? "";
  const title = summary.scale?.name ?? "x";
  useEffect(() => {
    const element = holder.current;
    if (element === null) {
      return undefined;
    }
    // A long table is scrolled in proportion: the wheel still moves three rows a notch.
    const wheel = (event: WheelEvent): void => {
      event.preventDefault();
      const rows = Math.sign(event.deltaY) * Math.max(1, Math.round(Math.abs(event.deltaY) / 33));
      setFirst((current) => {
        const next = Math.max(0, Math.min(summary.rows - 1, current + rows));
        element.scrollTop = Table.scrolled(next, element.clientHeight, summary.rows);
        return next;
      });
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => {
      element.removeEventListener("wheel", wheel);
    };
  }, [summary.rows]);
  const copy = () => {
    if (chosen !== undefined) {
      void studio.results.copyRows(summary, columns, chosen);
    }
  };
  return (
    <div
      className="table-view"
      ref={holder}
      tabIndex={0}
      onScroll={(event) => {
        const next = Table.first(event.currentTarget.scrollTop, height, summary.rows);
        setFirst((current) =>
          Math.abs(Table.scrolled(current, height, summary.rows) - event.currentTarget.scrollTop) < 1 ? current : next,
        );
      }}
      onKeyDown={(event) => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "c") {
          event.preventDefault();
          event.stopPropagation();
          copy();
        }
      }}
    >
      <div className="table-tall" style={{ height: Table.tall(summary.rows) }}>
        <table className="readings">
          <thead>
            <tr>
              <th>
                {title} ({unit})
              </th>
              {columns.map((column) => (
                <th key={column.column}>
                  {column.title} ({column.unit})
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from(page.rows[0] ?? [], (at, place) => (
              <tr
                key={page.first + place}
                aria-selected={studio.results.isChosen(chosen, page.first + place)}
                onClick={(event) => {
                  const row = page.first + place;
                  setChosen(studio.results.choose(chosen, row, event.shiftKey));
                  holder.current?.focus();
                }}
              >
                <td>{CursorFacts.written(at, unit)}</td>
                {columns.map((column, each) => (
                  <td key={column.column}>
                    {Table.cell(page.rows[each + 1]?.[place] ?? Number.NaN, column.unit, column.kind)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
