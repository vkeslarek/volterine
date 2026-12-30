import { Play } from "lucide-react";

import { useStudio, useView } from "../hooks/useStudio";
import { useTab } from "../hooks/useTab";
import { Forms } from "../model/Forms";
import { States } from "../model/State";
import { Modal } from "./Modal";
import { RunSettingsForm } from "./RunSettingsForm";

/** The settings of a run. What it does and what comes of it show in the results area. */
export function RunDialog() {
  const studio = useStudio();
  const tab = useTab();
  const advice = useView((state) => state.advice);
  const busy = useView((state) => States.busy(state.run));
  const span = useView((state) => state.step?.span);
  if (tab === undefined) {
    return null;
  }
  const timed = Forms.ticked(tab.design.run).includes("transient");
  const until = tab.design.run.transient.endless === true ? "until Stop" : span;
  const simulates = timed && until !== undefined && until !== "" ? `Simulates ${until}` : undefined;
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
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void studio.runner.start("start_run");
        }}
      >
        <RunSettingsForm settings={tab.design.run} />
        <div className="row">
          <button
            type="submit"
            className="primary"
            title={simulates}
            autoFocus={tab.design.run.analysis !== "transient"}
          >
            <Play size={14} /> Run
          </button>
          <button type="button" onClick={() => void studio.runner.start("start_check")}>
            Check only
          </button>
          <span className="hint">
            {simulates === undefined ? "" : `${simulates}. `}
            {busy ? "The run under way is ended first. " : ""}Ctrl+Enter runs again without this dialog.
          </span>
        </div>
      </form>
    </Modal>
  );
}
