import { useStudio } from "../hooks/useStudio";
import { States } from "../model/State";
import { Modal } from "./Modal";

/** Asks whether the board of a newer Volterine is to be written over. */
export function ReplaceBoardDialog(props: { directory: string }) {
  const studio = useStudio();
  const keep = () => {
    studio.projects.keepNewerBoard(props.directory);
  };
  return (
    <Modal title={`Replace the plots of ${States.title(props.directory)}?`} close={keep}>
      <p>`plots.json` was written by a newer Volterine. Writing the plots made here over it loses what it holds.</p>
      <footer>
        <button type="button" className="primary" onClick={keep}>
          Keep the file
        </button>
        <button type="button" onClick={() => void studio.projects.replaceBoard(props.directory)}>
          Replace it
        </button>
      </footer>
    </Modal>
  );
}
