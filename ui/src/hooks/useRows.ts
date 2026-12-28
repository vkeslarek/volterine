/** The rows of a result that a table has in view. */

import { useEffect, useState } from "react";

import type { ResultSummary } from "../model/ResultAnswers";
import { States } from "../model/State";
import type { TableColumn } from "../model/Table";
import { useStudio, useView } from "./useStudio";

/** `count` rows of `columns` from `first`: the scale, then each column, and the place of the first of them. */
export function useRows(
  summary: ResultSummary,
  columns: readonly TableColumn[],
  first: number,
  count: number,
): { first: number; rows: readonly Float64Array[] } {
  const studio = useStudio();
  const directory = useView((state) => States.active(state)?.directory ?? "");
  const [page, setPage] = useState<{ first: number; rows: readonly Float64Array[] }>({ first: 0, rows: [] });
  useEffect(() => {
    let wanted = true;
    void studio.projects.attempt(async () => {
      const asked = columns.map((column) => column.column);
      const rows = await studio.results.rows(directory, summary, asked, first, count);
      if (wanted) {
        setPage({ first, rows });
      }
    });
    return () => {
      wanted = false;
    };
  }, [studio, directory, summary, columns, first, count]);
  return page;
}
