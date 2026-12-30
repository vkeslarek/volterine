import type { Channel } from "../../hooks/useScope";
import { Quantity } from "../../model/Quantity";
import { SLOPES, type ScopeSettings, type Screen } from "../../model/Scope";
import { ScopeSteps } from "./ScopeSteps";

/** The time, auto-set, run and hold, and the trigger of a scope. */
export function ScopeTools(props: {
  settings: ScopeSettings;
  channels: readonly Channel[];
  per: number;
  screen: Screen | undefined;
  said: string;
  auto: () => Promise<void>;
  set: (change: (old: ScopeSettings) => ScopeSettings) => void;
  retime: (direction: 1 | -1) => void;
}) {
  const { settings, channels, per, screen, said, auto, set, retime } = props;
  const { held, level, slope, single } = settings;
  const source = channels.find((each) => each.key === settings.source) ?? channels[0];
  return (
    <div className="scope-tools">
      <ScopeSteps name="time per division" said={`${Quantity.written(per, "s")}/div`} step={retime} />
      <button type="button" onClick={() => void auto()}>
        Auto-set
      </button>
      <button
        type="button"
        aria-pressed={held !== undefined}
        onClick={() => {
          set((old) => ({ ...old, held: old.held === undefined ? screen : undefined, single: false }));
        }}
      >
        {held === undefined ? "Hold" : "Run"}
      </button>
      <button
        type="button"
        aria-pressed={single}
        onClick={() => {
          set((old) => ({ ...old, held: undefined, single: !old.single }));
        }}
      >
        Single
      </button>
      <label>
        trigger{" "}
        <select
          aria-label="Trigger channel"
          value={source?.key ?? ""}
          onChange={(event) => {
            set((old) => ({ ...old, source: event.target.value }));
          }}
        >
          {channels.map((each) => (
            <option key={each.key} value={each.key}>
              {each.name}
            </option>
          ))}
        </select>
      </label>
      <select
        aria-label="Trigger slope"
        value={slope}
        onChange={(event) => {
          const chosen = SLOPES.find((each) => each === event.target.value) ?? "rising";
          set((old) => ({ ...old, slope: chosen }));
        }}
      >
        {SLOPES.map((each) => (
          <option key={each}>{each}</option>
        ))}
      </select>
      <span className="mono">{Quantity.written(level, source?.signal.unit ?? "", 3)}</span>
      <span className="scope-said" role="status">
        {said}
      </span>
    </div>
  );
}
