import { useState } from "react";

import { useStudio, useView } from "../hooks/useStudio";
import { FolderBrowser } from "./FolderBrowser";
import { Modal } from "./Modal";

/** Asks for the name and the place of a new project. */
export function NewDialog() {
  const studio = useStudio();
  const [name, setName] = useState("");
  const [parent, setParent] = useState(useView((state) => state.parent));
  const close = () => {
    studio.store.set({ dialog: { kind: "none" }, notice: undefined });
  };
  return (
    <Modal title="New project" close={close}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void studio.projects.create(parent, name);
        }}
      >
        <label className="field">
          <span>name</span>
          <input
            autoFocus
            className="words"
            spellCheck={false}
            placeholder="low_pass"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
            }}
          />
        </label>
        <p className="hint">The project is made as a folder of this name inside:</p>
        <FolderBrowser path={parent} change={setParent} pick={setParent} />
        <footer>
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={name.trim() === ""}>
            Create
          </button>
        </footer>
      </form>
    </Modal>
  );
}
