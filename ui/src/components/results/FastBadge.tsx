import { Info } from "lucide-react";
import { useState } from "react";

import { useDismiss } from "../../hooks/useDismiss";
import { useOpening } from "../../hooks/useOpening";
import { useStudio } from "../../hooks/useStudio";
import { Fast } from "../../model/Fast";
import { FastWords, type FastMark } from "../../model/FastWords";
import type { ResultSummary } from "../../model/ResultAnswers";

/** The mark of a fast result in the head, which opens what the run did not check and the ways to mend it. */
export function FastBadge(props: { summary: ResultSummary; mark: FastMark }) {
  const studio = useStudio();
  const [open, setOpen] = useState(false);
  const { panel, style } = useOpening(open);
  const held = useDismiss<HTMLSpanElement>(open, () => {
    setOpen(false);
  });
  const { summary, mark } = props;
  const pulse = mark.report?.firstPulse;
  const precisely = () => {
    setOpen(false);
    void studio.runner.precisely();
  };
  return (
    <span className="fast-badge" ref={held}>
      <button
        type="button"
        className="badge"
        aria-expanded={open}
        title={FastWords.from(mark)}
        onClick={() => {
          setOpen(!open);
        }}
      >
        {FastWords.badge(mark)}
        <Info size={12} />
      </button>
      {summary.state === "failed" ? (
        <button type="button" title="A precise run may get past the point where this one failed." onClick={precisely}>
          Run precisely
        </button>
      ) : null}
      {open ? (
        <div
          className="fast-panel"
          role="dialog"
          aria-label="What this fast run did not check"
          ref={panel}
          style={style}
        >
          <h3>What this fast run did not check</h3>
          {FastWords.sentences(mark).map((each) => (
            <p key={each}>{each}</p>
          ))}
          <h4>Holds</h4>
          <ul>
            {Fast.HOLDS.map((each) => (
              <li key={each}>{each}</li>
            ))}
          </ul>
          <h4>May be off</h4>
          <ul>
            {Fast.mayBeOff(mark.step).map((each) => (
              <li key={each}>{each}</li>
            ))}
          </ul>
          {pulse === undefined ? null : (
            <button
              type="button"
              onClick={() => {
                studio.results.around(pulse.time, mark.step);
                setOpen(false);
              }}
            >
              Show the first short pulse
            </button>
          )}
          <button type="button" onClick={precisely}>
            Run precisely
          </button>
        </div>
      ) : null}
    </span>
  );
}
