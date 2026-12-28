import { useView } from "../../hooks/useStudio";

/** What the area of a project without results says, while no run speaks for itself. */
export function NoResult() {
  const running = useView((state) => state.run?.directory === state.active);
  return running ? null : (
    <p className="hint results-empty">No result yet: press Ctrl+Enter, or Run in the bar above.</p>
  );
}
