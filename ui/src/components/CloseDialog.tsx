import { useStudio } from "../hooks/useStudio";
import { States } from "../model/State";
import { Modal } from "./Modal";

/** Asks what to do with a project that has changes. */
export function CloseDialog(props: { directory: string }) {
  const studio = useStudio();
  const close = () => {
    studio.store.set({ dialog: { kind: "none" } });
  };
  return (
    <Modal title={`Close ${States.title(props.directory)}?`} close={close}>
      <p>It has changes that are not saved.</p>
      <footer>
        <button type="button" onClick={close}>
          Cancel
        </button>
        <button
          type="button"
          onClick={() => {
            studio.projects.close(props.directory, true);
          }}
        >
          Discard
        </button>
        <button type="button" className="primary" onClick={() => void studio.projects.saveAndClose(props.directory)}>
          Save and close
        </button>
      </footer>
    </Modal>
  );
}
