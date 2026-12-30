import { useStudio } from "../../hooks/useStudio";
import { Said } from "../Said";

/** What was closed last, while it can be taken back. */
export function ClosedLine(props: { said: string | undefined }) {
  const studio = useStudio();
  if (props.said === undefined) {
    return null;
  }
  return (
    <p className="closed-line" role="status">
      <Said words={props.said} />
      <button type="button" onClick={() => void studio.closing.undo()}>
        Undo
      </button>
    </p>
  );
}
