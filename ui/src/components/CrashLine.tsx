import { useState } from "react";

import { useStudio, useView } from "../hooks/useStudio";
import { Modal } from "./Modal";

/** Says that Volterine stopped unexpectedly, and shows or copies the report it left. Nothing is sent. */
export function CrashLine() {
  const studio = useStudio();
  const report = useView((state) => state.report);
  const [shown, setShown] = useState(false);
  if (report === undefined) {
    return null;
  }
  return (
    <div className="crash" role="status">
      Volterine stopped unexpectedly last time
      <button
        type="button"
        onClick={() => {
          setShown(true);
        }}
      >
        Show the report
      </button>
      <button type="button" onClick={() => void navigator.clipboard.writeText(report.text)}>
        Copy
      </button>
      <button
        type="button"
        onClick={() => {
          studio.store.set({ report: undefined });
        }}
      >
        Dismiss
      </button>
      {shown ? (
        <Modal
          title="Crash report"
          close={() => {
            setShown(false);
          }}
        >
          <p className="hint">{report.path}</p>
          <pre className="report">{report.text}</pre>
        </Modal>
      ) : null}
    </div>
  );
}
