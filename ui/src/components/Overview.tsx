import { useStudio } from "../hooks/useStudio";
import { useTab } from "../hooks/useTab";
import { Readout } from "../model/Readout";
import { States } from "../model/State";
import { PanelHead } from "./PanelHead";
import { Problem } from "./Problem";

/** The id of the list of problems, which the footer brings into view. */
export const PROBLEMS_LIST = "problems-list";

/** With nothing selected: the project, its probes, nets and problems. */
export function Overview() {
  const studio = useStudio();
  const tab = useTab();
  const sheet = studio.store.sheet();
  const kinds = sheet === undefined ? new Map<string, string>() : Readout.probes(sheet);
  if (tab === undefined) {
    return (
      <>
        <PanelHead />
        <p className="hint">Open a project to see the properties of its parts.</p>
      </>
    );
  }
  return (
    <>
      <PanelHead kind={States.title(tab.directory)} />
      <p className="hint mono path">{tab.directory}</p>
      {tab.design.probes.length === 0 ? null : (
        <section>
          <h3>Probes</h3>
          {tab.design.probes.map((probe) => (
            <button
              key={probe.name}
              type="button"
              className="item"
              onClick={() => {
                studio.editing.reveal(probe.name);
              }}
            >
              <b>{probe.name}</b> {kinds.get(probe.name) ?? probe.measures}
            </button>
          ))}
        </section>
      )}
      {States.problems(tab).length === 0 ? null : (
        <section id={PROBLEMS_LIST}>
          <h3>Problems</h3>
          {States.problems(tab).map((issue, place) => (
            <Problem key={place} issue={issue} />
          ))}
        </section>
      )}
    </>
  );
}
