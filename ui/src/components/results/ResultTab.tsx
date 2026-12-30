import { History, X } from "lucide-react";
import { useState } from "react";

import { useInSight } from "../../hooks/useInSight";
import { useStudio } from "../../hooks/useStudio";
import type { ResultSummary } from "../../model/ResultAnswers";
import { ResultRow } from "../../model/ResultRow";
import type { MenuAt } from "./ResultMenu";

/** The tab of one result: its name, a sign when it is older than the drawing, and what closes it. */
export function ResultTab(props: { summary: ResultSummary; front: boolean; menu: (at: MenuAt) => void }) {
  const studio = useStudio();
  const { summary, front, menu } = props;
  const seen = useInSight<HTMLSpanElement>(front);
  const [typed, setTyped] = useState<string>();
  const title = ResultRow.title(summary);
  const [stem, number] = ResultRow.parted(title);
  const close = () => void studio.closing.close([summary.run]);
  const named = () => {
    if (typed !== undefined && typed !== title) {
      void studio.closing.rename(summary, typed);
    }
    setTyped(undefined);
  };
  return (
    <span
      ref={seen}
      className={front ? "result-tab front" : "result-tab"}
      onAuxClick={(event) => {
        if (event.button === 1) {
          close();
        }
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        menu({ run: summary.run, left: event.clientX, top: event.clientY });
      }}
    >
      {typed === undefined ? (
        <button
          type="button"
          role="tab"
          aria-selected={front}
          title={ResultRow.about(summary)}
          onClick={() => {
            studio.results.show(summary.analysis, undefined, summary.number);
          }}
          onDoubleClick={() => {
            setTyped(title);
          }}
        >
          <span className="name">{stem}</span>
          {number === "" ? null : <span>{number}</span>}
        </button>
      ) : (
        <input
          aria-label="Name of the result"
          value={typed}
          ref={(input) => input?.focus()}
          onChange={(event) => {
            setTyped(event.target.value);
          }}
          onBlur={named}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              named();
            } else if (event.key === "Escape") {
              setTyped(undefined);
            }
          }}
        />
      )}
      {summary.stale ? <History size={11} aria-label="before the last change" /> : null}
      <button type="button" className="result-close icon" aria-label={`Close ${title}`} title="Close" onClick={close}>
        <X size={11} />
      </button>
    </span>
  );
}
