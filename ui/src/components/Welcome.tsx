import { useStudio } from "../hooks/useStudio";

/** What the middle shows before a project is open. */
export function Welcome() {
  const studio = useStudio();
  return (
    <div className="welcome">
      <h1>
        Volt<b>erine</b>
      </h1>
      <p>Draw a circuit, run it with Piperine.</p>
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
    </div>
  );
}
