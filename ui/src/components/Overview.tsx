import { useStudio, useView } from "../hooks/useStudio";
import { States } from "../model/State";

/** With nothing selected: the project, its probes, nets and problems. */
export function Overview() {
  const studio = useStudio();
  const tab = useView((state) => States.active(state));
  if (tab === undefined) {
    return <p className="hint">Open a project to see the properties of its parts.</p>;
  }
  return (
    <>
      <p className="kind">{States.title(tab.directory)}</p>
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
              <b>{probe.name}</b> {probe.measures}
            </button>
          ))}
        </section>
      )}
      {States.problems(tab).length === 0 ? null : (
        <section>
          <h3>Problems</h3>
          {States.problems(tab).map((issue, place) => (
            <button
              key={place}
              type="button"
              className="item fault-item"
              onClick={() => {
                if (issue.element !== undefined) {
                  studio.editing.reveal(issue.element);
                }
              }}
            >
              {issue.message}
            </button>
          ))}
        </section>
      )}
    </>
  );
}
