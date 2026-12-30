import { useAsked } from "../hooks/useAsked";
import { useStudio } from "../hooks/useStudio";
import { Modal } from "./Modal";

/** The folders Volterine writes in, with their sizes. */
export function SettingsDialog() {
  const studio = useStudio();
  const [folders, setFolders] = useAsked(() => studio.installation.folders());
  return (
    <Modal
      title="Settings"
      close={() => {
        studio.store.set({ dialog: { kind: "none" }, notice: undefined });
      }}
    >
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
