import { useState } from "react";

import { useStudio } from "../../hooks/useStudio";
import { FastWords, type FastMark } from "../../model/FastWords";

/** The mark of a fast result in the head, which opens what the run did not check and the way to its first short pulse. */
export function FastBadge(props: { mark: FastMark }) {
  const studio = useStudio();
  const [open, setOpen] = useState(false);
  const { mark } = props;
  const pulse = mark.report?.firstPulse;
  return (
    <span className="fast-badge">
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
      </button>
      {open ? (
        <div className="fast-panel" role="dialog" aria-label="What a fast run did not check">
          <ul>
            {FastWords.sentences(mark).map((each) => (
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
        </div>
      ) : null}
    </span>
  );
}
