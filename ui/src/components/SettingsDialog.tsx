import { useAsked } from "../hooks/useAsked";
import { useStudio, useView } from "../hooks/useStudio";
import { Modal } from "./Modal";

/** The compiler of a package, and the folders Volterine writes in, with their sizes. */
export function SettingsDialog() {
  const studio = useStudio();
  const [folders, setFolders] = useAsked(() => studio.installation.folders());
  const [menu, setMenu] = useAsked(() => studio.installation.menu());
  const [compilers] = useAsked(() => studio.installation.compilers());
  const [about] = useAsked(() => studio.installation.about());
  const compiler = useView((state) => state.compiler);
  return (
    <Modal
      title="Settings"
      close={() => {
        studio.store.set({ dialog: { kind: "none" }, notice: undefined });
      }}
    >
      {about === undefined ? null : <p>Simulator: {about.simulator}</p>}
      {compilers?.packaged === true ? (
        <label>
          Rust compiler
          <select
            value={compiler}
            onChange={(event) => {
              studio.store.set({ compiler: event.target.value === "machine" ? "machine" : "carried" });
            }}
          >
            <option value="carried">The one that came with Volterine</option>
            <option value="machine" disabled={compilers.refusal !== undefined}>
              The one on this machine
            </option>
          </select>
          <span className="hint">Each circuit is compiled with it.</span>
          {compilers.refusal === undefined ? null : <span className="hint">{compilers.refusal}</span>}
        </label>
      ) : null}
      <dl className="facts">
        {folders?.map((folder) => (
          <div key={folder.name}>
            <dt>{folder.name}</dt>
            <dd>
              {folder.path} <span className="hint">{folder.size}</span>
            </dd>
          </div>
        ))}
      </dl>
      <footer>
        {menu?.present === true ? (
          <button
            type="button"
            onClick={() =>
              void studio.projects.attempt(async () => {
                setMenu(await studio.installation.setMenu("remove_from_menu"));
              })
            }
          >
            Remove from the menu
          </button>
        ) : null}
        <button
          type="button"
          onClick={() =>
            void studio.projects.attempt(async () => {
              setFolders(await studio.installation.emptyCache());
            })
          }
        >
          Empty the cache
        </button>
      </footer>
    </Modal>
  );
}
