import { Play, Square } from "lucide-react";
import { useState } from "react";

import { useStudio, useView } from "../hooks/useStudio";
import { States } from "../model/State";
import { Modal } from "./Modal";
import { RunResult } from "./RunResult";
import { RunSettingsForm } from "./RunSettingsForm";

/** The settings of a run and, below them, its result. */
export function RunDialog() {
  const studio = useStudio();
  const tab = useView((state) => States.active(state));
  const run = useView((state) => state.run);
  const advice = useView((state) => state.advice);
  const notice = useView((state) => state.notice);
  const [checking, setChecking] = useState(false);
  if (tab === undefined) {
    return null;
  }
  const mine = run?.directory === tab.directory ? run : undefined;
  const busy = mine !== undefined && (mine.status === undefined || mine.status.state === "running");
  const start = (command: "start_run" | "start_check") => {
    setChecking(command === "start_check");
    void studio.runner.start(command);
  };
  return (
    <Modal
      title={`Run ${States.title(tab.directory)}`}
      wide
      close={() => {
        studio.store.set({ dialog: { kind: "none" } });
      }}
    >
      {advice.map((each) => (
        <p key={each} className="note">
          {each}
        </p>
      ))}
      <RunSettingsForm settings={tab.design.run} />
      <div className="row">
        <button
          type="button"
          className="primary"
          disabled={busy}
          onClick={() => {
            start("start_run");
          }}
        >
          <Play size={14} /> Run
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            start("start_check");
          }}
        >
          Check only
        </button>
        {busy ? (
          <button type="button" onClick={() => void studio.runner.cancel()}>
            <Square size={13} /> Cancel
          </button>
        ) : null}
        <span className="hint">
          The first run of a new set of parts compiles them; heavy transistor models can take a minute.
        </span>
      </div>
      {notice === undefined ? null : <p className="fault-item">{notice}</p>}
      {busy && mine.status === undefined ? <p className="run-state running">starting…</p> : null}
      {mine?.status === undefined ? null : <RunResult status={mine.status} checked={checking} />}
    </Modal>
  );
}
