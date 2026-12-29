/** The histogram or scatter of the curves of a plot, counted by the core. */

import { useMemo } from "react";

import type { Card } from "../model/Board";
import type { ResultSummary } from "../model/ResultAnswers";
import type { Statistics } from "../model/Statistics";
import { States } from "../model/State";
import { useLatest } from "./useLatest";
import { useStudio, useView } from "./useStudio";

/**
 * What `card` shows of the `columns` of `summary`, over the range between its cursors when both are set. While a new
 * count is made, or when it was refused, the one before stays and is told as old.
 */
export function useStatistics(
  summary: ResultSummary,
  card: Card,
  columns: readonly number[],
): { readonly shown: Statistics | undefined; readonly old: boolean } {
  const studio = useStudio();
  const directory = useView((state) => States.active(state)?.directory ?? "");
  const asked = columns.join(" ");
  const { id, kind, bins } = card;
  const from = card.a?.at;
  const to = card.b?.at;
  const now = JSON.stringify([asked, kind, bins, from, to]);
  const ask = useMemo(() => {
    if (asked === "" || directory === "") {
      return undefined;
    }
    return async () => {
      const request = { columns: asked.split(" ").map(Number), bins: kind === "histogram" ? bins : 0, from, to };
      const shown = await studio.results.statistics(directory, summary, request, id);
      return shown === undefined ? undefined : { run: summary.run, wanted: now, shown };
    };
  }, [studio, directory, summary, asked, id, kind, bins, from, to, now]);
  const fetched = useLatest(ask);
  const shown = fetched?.run === summary.run && asked !== "" ? fetched.shown : undefined;
  return { shown, old: shown !== undefined && fetched?.wanted !== now };
}
