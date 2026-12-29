import { CircleStop, History, TriangleAlert } from "lucide-react";

import type { ResultSummary } from "../../model/ResultAnswers";
import { RunWords } from "../../model/RunWords";
import { RunAgain } from "./RunAgain";

/**
 * What has to be said of a result, for the head of an area too low for the lines of it: a sign for each that tells it
 * when pointed at, and the button to run again. The theme shows these or the lines, never both.
 */
export function ResultSigns(props: { summary: ResultSummary }) {
  const { summary } = props;
  const ending = RunWords.ending(summary);
  // A result that is gone says so in its own line at every height.
  if (summary.gone !== undefined || (!summary.stale && ending === undefined)) {
    return null;
  }
  const Ending = summary.state === "failed" ? TriangleAlert : CircleStop;
  return (
    <span className="result-signs">
      {summary.stale ? (
        <span role="img" aria-label="before the last change" title="before the last change">
          <History size={15} />
        </span>
      ) : null}
      {ending === undefined ? null : (
        <span role="img" aria-label={ending} title={ending}>
          <Ending size={15} />
        </span>
      )}
      {summary.stale ? <RunAgain analysis={summary.analysis} short /> : null}
    </span>
  );
}
