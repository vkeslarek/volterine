import { TriangleAlert } from "lucide-react";

import type { ResultSummary } from "../../model/ResultAnswers";
import { RunWords } from "../../model/RunWords";
import { RunAgain } from "./RunAgain";

/** What has to be said of a result before it is read: that it is older than the drawing, how it ended, or that it is gone. */
export function ResultNotes(props: { summary: ResultSummary }) {
  const { summary } = props;
  const again = <RunAgain analysis={summary.analysis} />;
  if (summary.gone !== undefined) {
    return (
      <div className="result-notes" role="alert">
        <TriangleAlert size={14} />
        <span>This result is gone: {summary.gone}</span>
        {again}
      </div>
    );
  }
  const ending = RunWords.ending(summary);
  return (
    <>
      {summary.stale ? (
        <div className="result-notes stale" role="status">
          <TriangleAlert size={14} />
          <span>before the last change</span>
          {again}
        </div>
      ) : null}
      {ending === undefined ? null : <p className="result-notes">{ending}</p>}
      {summary.notes.map((note) => (
        <p key={note} className="result-notes">
          {note}
        </p>
      ))}
    </>
  );
}
