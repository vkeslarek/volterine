import { useState } from "react";

import { useStudio } from "../hooks/useStudio";
import { FolderBrowser } from "./FolderBrowser";
import { Modal } from "./Modal";

/** Asks for the folder of a project. */
export function OpenDialog() {
  const studio = useStudio();
  const [path, setPath] = useState("~");
  const close = () => {
    studio.store.set({ dialog: { kind: "none" }, notice: undefined });
  };
  return (
    <Modal title="Open project" close={close}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void studio.projects.open(path);
        }}
      >
        <p className="hint">A project is a folder with a design.json.</p>
        <FolderBrowser path={path} change={setPath} pick={(chosen) => void studio.projects.open(chosen)} />
        <footer>
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button type="submit" className="primary">
            Open
          </button>
        </footer>
      </form>
    </Modal>
  );
}
