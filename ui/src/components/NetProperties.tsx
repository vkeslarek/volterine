import { useStudio } from "../hooks/useStudio";
import { Fields } from "../model/Fields";
import type { Segment } from "../model/Geometry";
import { Readout } from "../model/Readout";
import type { Sheet } from "../model/Sheet";
import { NetReading } from "./NetReading";
import { PanelHead } from "./PanelHead";
import { TextField } from "./TextField";

/** The net of the wire that was clicked: its name and what it joins. */
export function NetProperties(props: { sheet: Sheet; wire: Segment }) {
  const studio = useStudio();
  const facts = Readout.net(props.sheet, props.wire);
  return (
    <>
      <PanelHead kind={facts.ground ? "Ground net" : "Net"} />
      {facts.type === undefined ? null : <p className="hint">Type of wire: {facts.type}</p>}
      {facts.ground ? (
        <p className="hint">Every wire here is the reference, gnd: its voltage is always 0 V.</p>
      ) : (
        <>
          <TextField
            label="Net name"
            words
            value={facts.labelled ? facts.name : ""}
            placeholder="unnamed"
            commit={(name) => studio.editing.fields((sheet) => Fields.namedNet(sheet, props.wire, name.trim()))}
          />
          <p className="hint">Wires and labels with one name are one net.</p>
        </>
      )}
      <NetReading sheet={props.sheet} wire={props.wire} />
      {facts.terminals.length === 0 ? null : (
        <section>
          <h3>Joins</h3>
          <p className="mono">{facts.terminals.join(", ")}</p>
        </section>
      )}
    </>
  );
}
