import { FastWords } from "../../model/FastWords";
import { useEffect, useMemo, useRef, useState } from "react";

import { useSize } from "../../hooks/usePlot";
import { useRows } from "../../hooks/useRows";
import { useStudio } from "../../hooks/useStudio";
import { useSubjects } from "../../hooks/useSubjects";
import type { PlotState } from "../../model/Plot";
import type { ResultSummary } from "../../model/ResultAnswers";
import { CursorFacts } from "../../model/Readings";
import { ROW, Table } from "../../model/Table";
import { ExportOfView } from "./ExportOfView";

/** Every row of a result, fetched as it is scrolled to; a press and a Shift press select rows, Ctrl+C copies them. */
export function TableView(props: { summary: ResultSummary; plot: PlotState; directory: string }) {
  const studio = useStudio();
  const { summary, plot } = props;
  const holder = useRef<HTMLDivElement>(null);
  const [, height] = useSize(holder);
  const [first, setFirst] = useState(0);
  const [chosen, setChosen] = useState<readonly [number, number] | undefined>(undefined);
  const subjects = useSubjects();
  const columns = useMemo(() => Table.columns(plot, summary, subjects), [plot, summary, subjects]);
  // The head takes a row, and only whole rows are shown: a table taller than its view would push its head away.
  const body = Math.max(ROW, height - ROW);
  const count = Math.floor(body / ROW);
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
        element.scrollTop = Table.scrolled(next, element.clientHeight - ROW, summary.rows);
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
        const top = event.currentTarget.scrollTop;
        const next = Table.first(top, body, summary.rows);
        // A scroll the wheel made is at its row already: rounding must not move it to another.
        setFirst((current) => (Math.abs(Table.scrolled(current, body, summary.rows) - top) < 1 ? current : next));
      }}
      onKeyDown={(event) => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "c") {
          event.preventDefault();
          event.stopPropagation();
          copy();
        }
      }}
    >
      <ExportOfView summary={summary} plot={plot} directory={props.directory} />
      {summary.fast === undefined ? null : <p className="hint">{FastWords.badge(summary.fast)}</p>}
      <div className="table-tall" style={{ height: Table.tall(summary.rows) + ROW }}>
        <table className="readings" style={{ width: Table.width(title, unit, columns) }}>
          <thead>
            <tr>
              <th>
                {title} ({unit})
              </th>
              {columns.map((column, each) => (
                <th key={`${String(each)} ${String(column.column)}`}>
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
                  <td key={`${String(each)} ${String(column.column)}`}>
                    {Table.cell(page.rows[each + 1]?.[place] ?? Number.NaN, column)}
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
