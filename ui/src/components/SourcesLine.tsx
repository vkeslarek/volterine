import { useStudio, useView } from "../hooks/useStudio";
import { Operating } from "../model/Operating";
import { Results } from "../model/Results";
import { Sheet } from "../model/Sheet";
import { SourcesAtStart } from "../model/SourcesAtStart";
import { States } from "../model/State";

/** That an operating point takes each source at time 0, and what follows when that is nothing. */
export function SourcesLine() {
  const studio = useStudio();
  const catalog = useView((state) => state.catalog);
  const tab = useView((state) => States.active(state));
  if (catalog === undefined || tab === undefined) {
    return null;
  }
  const sheet = new Sheet(tab.design, catalog);
  const said = SourcesAtStart.of(sheet, new Operating(sheet, Results.operatingOf(tab.results)));
  if (said === undefined) {
    return null;
  }
  const { atRest } = said;
  const link = (name: string) => (
    <button
      type="button"
      className="link"
      onClick={() => {
        studio.store.set({ dialog: { kind: "none" } });
        studio.editing.show([name]);
      }}
    >
      {name}
    </button>
  );
  return (
    <div className="sources-line">
      <p className="hint" title={said.whole}>
        {said.line}
      </p>
      {atRest === undefined ? null : (
        <p className="note">
          Every source is 0 at t = 0, so the whole circuit is at rest; give {link(atRest)} an offset or a DC value, or
          run a Transient.
        </p>
      )}
    </div>
  );
}
