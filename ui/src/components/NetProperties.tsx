import { useStudio, useView } from "../hooks/useStudio";
import { Fields } from "../model/Fields";
import type { Segment } from "../model/Geometry";
import { Readout } from "../model/Readout";
import type { Sheet } from "../model/Sheet";
import { States } from "../model/State";
import { TextField } from "./TextField";

/** The net of the wire that was clicked: its name and what it joins. */
export function NetProperties(props: { sheet: Sheet; wire: Segment }) {
  const studio = useStudio();
  const analyzed = useView((state) => States.active(state)?.nets);
  const facts = Readout.net(props.sheet, props.wire, analyzed ?? []);
  return (
    <>
      <p className="kind">{facts.ground ? "Ground net" : "Net"}</p>
      {facts.ground ? (
        <p className="hint">Every wire here is the reference, gnd: its voltage is always 0 V.</p>
      ) : (
        <>
          <TextField
            label="Net name"
            value={facts.labelled ? facts.name : ""}
            placeholder={facts.name}
            commit={(name) => {
              studio.editing.fields((sheet) => Fields.namedNet(sheet, props.wire, name.trim()));
            }}
          />
          <p className="hint">Wires and labels with one name are one net.</p>
        </>
      )}
      {facts.terminals.length === 0 ? null : (
        <section>
          <h3>Joins</h3>
          <p className="mono">{facts.terminals.join(", ")}</p>
        </section>
      )}
    </>
  );
}
