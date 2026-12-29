/** What the digital signals of a plot passed through at the instant of a cursor. */

import { useMemo } from "react";

import { States } from "../model/State";
import type { ResultSummary } from "../model/ResultAnswers";
import { useLatest } from "./useLatest";
import { useStudio, useView } from "./useStudio";

/** The values of each of `columns` at `at`; none without a cursor, or while they are asked for. */
export function useInstant(summary: ResultSummary, columns: readonly number[], at: number | undefined): number[][] {
  const studio = useStudio();
  const directory = useView((state) => States.active(state)?.directory ?? "");
  const asked = columns.join(" ");
  const wanted = JSON.stringify([summary.run, asked, at]);
  const ask = useMemo(() => {
    if (asked === "" || directory === "" || at === undefined) {
      return undefined;
    }
    return async () => ({
      wanted,
      values: await studio.results.instant(directory, summary, asked.split(" ").map(Number), at),
    });
  }, [studio, directory, summary, asked, at, wanted]);
  const fetched = useLatest(ask);
  return fetched?.wanted === wanted ? fetched.values : [];
}
