/** The histogram or scatter of the curves of a plot, counted by the core. */

import { useEffect, useState } from "react";

import type { Card } from "../model/Board";
import type { ResultSummary } from "../model/ResultAnswers";
import type { Statistics } from "../model/Statistics";
import { States } from "../model/State";
import { useStudio, useView } from "./useStudio";

/** What `card` shows of the `columns` of `summary`, over the range between its cursors when both are set. */
export function useStatistics(summary: ResultSummary, card: Card, columns: readonly number[]): Statistics | undefined {
  const studio = useStudio();
  const directory = useView((state) => States.active(state)?.directory ?? "");
  const asked = columns.join(" ");
  const { id, kind, bins } = card;
  const from = card.a?.at;
  const to = card.b?.at;
  const [fetched, setFetched] = useState<{ run: string; shown: Statistics }>();
  useEffect(() => {
    if (asked === "" || directory === "") {
      return undefined;
    }
    let wanted = true;
    void studio.projects.attempt(async () => {
      const request = { columns: asked.split(" ").map(Number), bins: kind === "histogram" ? bins : 0, from, to };
      const shown = await studio.results.statistics(directory, summary, request, id);
      if (wanted && shown !== undefined) {
        setFetched({ run: summary.run, shown });
      }
    });
    return () => {
      wanted = false;
    };
  }, [studio, directory, summary, asked, id, kind, bins, from, to]);
  return fetched?.run === summary.run && asked !== "" ? fetched.shown : undefined;
}
