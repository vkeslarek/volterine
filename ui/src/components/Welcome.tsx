import { useStudio, useView } from "../hooks/useStudio";
import { MenuCard } from "./MenuCard";
import { States } from "../model/State";

/** What the middle shows before a project is open. */
export function Welcome() {
  const studio = useStudio();
  const recent = useView((state) => state.recent);
  return (
    <div className="welcome">
      <h1>
        Volt<b>erine</b>
      </h1>
      <p>Draw a circuit, run it with Piperine.</p>
      <MenuCard />
      <div className="actions">
        <button
          type="button"
          className="primary"
          onClick={() => {
            studio.store.set({ dialog: { kind: "new" } });
          }}
        >
          New project
        </button>
        <button
          type="button"
          onClick={() => {
            studio.store.set({ dialog: { kind: "open" } });
          }}
        >
          Open project
        </button>
      </div>
      {recent.length === 0 ? null : (
        <ul className="recent" aria-label="Last projects">
          {recent.map((directory) => (
            <li key={directory}>
              <button
                type="button"
                title={directory}
                onClick={() => {
                  void studio.projects.open(directory);
                }}
              >
                {States.title(directory)}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
