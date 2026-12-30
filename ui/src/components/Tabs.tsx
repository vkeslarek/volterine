import { Pause, Play, X } from "lucide-react";

import { useStudio, useView } from "../hooks/useStudio";
import { States } from "../model/State";

/** The open projects. */
export function Tabs() {
  const studio = useStudio();
  const tabs = useView((state) => state.tabs);
  const active = useView((state) => state.active);
  const runs = useView((state) => state.runs);
  if (tabs.length === 0) {
    return null;
  }
  return (
    <nav className="tabs" role="tablist" aria-label="Open projects">
      {tabs.map((tab) => {
        const title = States.title(tab.directory);
        return (
          <span key={tab.directory} className={tab.directory === active ? "tab active" : "tab"}>
            <button
              type="button"
              role="tab"
              aria-selected={tab.directory === active}
              title={tab.directory}
              onClick={() => {
                studio.projects.activate(tab.directory);
              }}
            >
              {title}
              {!States.busy(runs[tab.directory]) ? null : runs[tab.directory]?.status?.state === "paused" ? (
                <Pause size={11} aria-label="paused" />
              ) : (
                <Play size={11} aria-label="running" />
              )}
              {States.dirty(tab) ? <i className="dot" aria-label="not saved" /> : null}
            </button>
            <button
              type="button"
              className="close icon"
              aria-label={`Close ${title}`}
              onClick={() => {
                studio.projects.close(tab.directory);
              }}
            >
              <X size={12} />
            </button>
          </span>
        );
      })}
    </nav>
  );
}
