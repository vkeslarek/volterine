import { useStudio } from "../hooks/useStudio";
import { States } from "../model/State";
import { Modal } from "./Modal";

/** Offers, once, what was not saved before the program ended. */
export function RecoveryDialog(props: { directory: string; at: number }) {
  const studio = useStudio();
  const leave = () => void studio.projects.attempt(() => studio.recovery.leave(props.directory));
  return (
    <Modal title={`${States.title(props.directory)}: take what was not saved?`} close={leave}>
      <p>A drawing that was not saved is kept from {new Date(props.at).toLocaleString()}.</p>
      <footer>
        <button type="button" onClick={leave}>
          Leave it
        </button>
        <button
          type="button"
          className="primary"
          onClick={() => void studio.projects.attempt(() => studio.recovery.take(props.directory))}
        >
          Take it
        </button>
      </footer>
    </Modal>
  );
}
