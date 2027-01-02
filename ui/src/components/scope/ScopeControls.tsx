import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";

import { useStudio } from "../../hooks/useStudio";
import type { ScopeView } from "../../hooks/useScope";
import { Quantity } from "../../model/Quantity";
import { SLOPES, Scope, type Screen } from "../../model/Scope";
import { PaceChoice } from "./PaceChoice";
import { ScopeLine } from "./ScopeLine";
import { ScopeSteps } from "./ScopeSteps";

/** Time, auto-set, hold and the trigger. */
export function ScopeControls(props: {
  view: ScopeView;
  screen: Screen | undefined;
  /** What is said of peaks off the screen. */
  beyond: string | undefined;
  /** Whether the run ended and its last rows are on the screen. */
  still: boolean;
  auto: () => Promise<void>;
  retime: (direction: 1 | -1) => void;
  pan: (divisions: number) => void;
}) {
  const { view, screen, beyond, still, auto, retime, pan } = props;
  const studio = useStudio();
  const { instrument } = studio.results;
  const { settings, per, held, summary } = view;
  // A screen slower than what the run keeps by itself fills as the run goes on.
  const longer =
    per > Scope.within(view.stretch)
      ? { first: summary?.reach?.[0] ?? 0, filling: held === undefined && summary?.state === "running" }
      : undefined;
  const said = screen === undefined ? "" : Scope.said(screen, summary ?? {}, longer);
  return (
    <>
      <ScopeLine label="Time">
        <ScopeSteps name="time per division" said={`${Quantity.written(per, "s")}/div`} step={retime} />
        <button type="button" onClick={() => void auto()}>
          Auto-set
        </button>
      </ScopeLine>
      <ScopeLine label="Screen">
        <button
          type="button"
          aria-pressed={held !== undefined}
          onClick={() => {
            instrument.hold(held === undefined ? screen : undefined);
          }}
        >
          {held === undefined ? <Pause size={13} /> : <Play size={13} />} {held === undefined ? "Hold" : "Follow"}
        </button>
        <button
          type="button"
          aria-pressed={settings.single}
          onClick={() => {
            instrument.hold(undefined);
            instrument.set((old) => ({ ...old, single: !old.single }));
          }}
        >
          Single
        </button>
        {held === undefined && !still ? null : (
          <>
            <button
              className="icon"
              type="button"
              aria-label="Earlier"
              onClick={() => {
                pan(-5);
              }}
            >
              <ChevronLeft size={13} />
            </button>
            <button
              className="icon"
              type="button"
              aria-label="Later"
              onClick={() => {
                pan(5);
              }}
            >
              <ChevronRight size={13} />
            </button>
          </>
        )}
      </ScopeLine>
      <ScopeLine label="Trigger" className="trigger">
        <select
          aria-label="Trigger slope"
          value={settings.slope}
          onChange={(event) => {
            const slope = SLOPES.find((each) => each === event.target.value) ?? "rising";
            instrument.set((old) => ({ ...old, slope }));
          }}
        >
          {SLOPES.map((each) => (
            <option key={each} value={each}>
              {each}
            </option>
          ))}
        </select>
        <span className="scope-said mono" role="status" title={said}>
          {said}
        </span>
        {/* Its own room: what is off the screen is said whatever the trigger says. */}
        <span className="scope-peaks mono" role="status" title={beyond}>
          {beyond}
        </span>
      </ScopeLine>
      <PaceChoice />
    </>
  );
}
