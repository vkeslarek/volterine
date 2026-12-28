import { useStudio, useView } from "../hooks/useStudio";
import type { AnalysisForm } from "../model/Forms";

/** The ports an analysis is measured between, and the way to place one when something is wrong with them. */
export function PortList(props: { form: AnalysisForm }) {
  const studio = useStudio();
  const { form } = props;
  const port = useView((state) => state.catalog?.data.parts.find((part) => part.numbered !== undefined));
  const measured = form.ports.length > 0 || form.analysis === "sp";
  if (!measured || port === undefined) {
    return null;
  }
  return (
    <div className="ports">
      {form.ports.length === 0 ? null : <p>Ports: {form.ports.join(" · ")}</p>}
      {form.problems.length === 0 ? null : (
        <button
          type="button"
          onClick={() => {
            const tool = { kind: "place" as const, part: port.id, turn: port.turn, mirror: false };
            studio.store.set({ dialog: { kind: "none" }, tool });
          }}
        >
          Place a port
        </button>
      )}
    </div>
  );
}
