import { useView } from "../../hooks/useStudio";
import { States } from "../../model/State";

/** What the area of a project without results says, while no run speaks for itself. */
export function NoResult() {
  // A run under way, or one that found faults, speaks for itself.
  const running = useView(
    (state) => States.run(state) !== undefined || States.told(state)?.status?.issues !== undefined,
  );
  return running ? null : (
    <p className="hint results-empty">No result yet: press Ctrl+Enter, or Run in the bar above.</p>
  );
}
