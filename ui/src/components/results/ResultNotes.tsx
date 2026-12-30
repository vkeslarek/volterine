import { CircleStop, History, Info, TriangleAlert, type LucideIcon } from "lucide-react";

import { useStudio, useView } from "../../hooks/useStudio";
import type { ResultSummary } from "../../model/ResultAnswers";
import { RunWords } from "../../model/RunWords";
import { States } from "../../model/State";
import { Said } from "../Said";
import { Sentence } from "../../model/Sentence";

/** One thing to be said: its sign and its words, which are also its title where there is room for the sign alone. */
function Note(props: { sign: LucideIcon; words: string; kind?: string; role?: "alert" | "status" }) {
  const Sign = props.sign;
  return (
    <p className={`result-notes${props.kind ?? ""}`} role={props.role} title={Sentence.bare(props.words)}>
      <Sign size={14} />
      <span>
        <Said words={props.words} />
      </span>
    </p>
  );
}

/** That what is shown is of the circuit as it was before it was edited. */
export function StaleNote(props: { summary: ResultSummary | undefined }) {
  return props.summary?.gone === undefined && props.summary?.stale === true ? (
    <Note sign={History} words="before the last change" kind=" stale" role="status" />
  ) : null;
}

/**
 * What has to be said before a result is read, in the top line: that it is older than the drawing, how it ended or that
 * it is gone.
 */
export function ResultNotes(props: { summary: ResultSummary | undefined }) {
  const studio = useStudio();
  const same = useView((state) => States.active(state)?.results.same);
  const { summary } = props;
  const ending = summary === undefined || summary.gone !== undefined ? undefined : RunWords.ending(summary);
  return (
    <div className="result-sayings">
      {summary !== undefined && same === summary.run ? (
        <>
          <Note sign={Info} words="Same circuit and settings as this result" role="status" />
          <button type="button" onClick={() => void studio.runner.start("start_run", [summary.analysis])}>
            Run anyway
          </button>
        </>
      ) : null}
      {summary?.gone === undefined ? null : (
        <Note sign={TriangleAlert} words={`This result is gone: ${summary.gone}`} role="alert" />
      )}
      <StaleNote summary={summary} />
      {ending === undefined ? null : (
        <Note sign={summary?.state === "failed" ? TriangleAlert : CircleStop} words={ending} />
      )}
      {summary?.gone === undefined ? summary?.notes.map((note) => <Note key={note} sign={Info} words={note} />) : null}
    </div>
  );
}
