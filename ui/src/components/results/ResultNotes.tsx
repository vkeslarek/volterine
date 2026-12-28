import { RotateCw, TriangleAlert } from "lucide-react";

import { useStudio, useView } from "../../hooks/useStudio";
import type { ResultSummary } from "../../model/ResultAnswers";
import { RunWords } from "../../model/RunWords";
import { States } from "../../model/State";

/** What has to be said of a result before it is read: that it is older than the drawing, how it ended, or that it is gone. */
export function ResultNotes(props: { summary: ResultSummary }) {
  const studio = useStudio();
  const busy = useView((state) => States.busy(state.run));
  const { summary } = props;
  const again = (
    <button
      type="button"
      disabled={busy}
      title="Ctrl+Enter"
      onClick={() => void studio.runner.start("start_run", summary.analysis)}
    >
      <RotateCw size={13} /> Run again
    </button>
  );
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
