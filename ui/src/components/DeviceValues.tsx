import { useDevice } from "../hooks/useValues";
import { useView } from "../hooks/useStudio";
import type { Component } from "../model/Design";
import { DeviceRows } from "../model/DeviceRows";
import { Operating } from "../model/Operating";
import { Results } from "../model/Results";
import type { Sheet } from "../model/Sheet";
import { States } from "../model/State";
import { AllValues } from "./AllValues";
import { ModelReading } from "./ModelReading";

/** What the operating point says of one part. */
export function DeviceValues(props: { sheet: Sheet; component: Component }) {
  const tab = useView((state) => States.active(state));
  const { readout, act } = useDevice(props.component.id);
  if (tab === undefined) {
    return null;
  }
  const operating = new Operating(props.sheet, Results.operatingOf(tab.results));
  const rows = DeviceRows.main(props.sheet, props.component, operating, readout);
  if (rows.length === 0 && (readout === undefined || (readout.state === "ready" && readout.all.length === 0))) {
    return null;
  }
  return (
    <section className={operating.stale ? "device stale" : "device"} aria-label="Operating point">
      <div className="device-head">
        <h3>Operating point</h3>
        {readout === undefined ? null : <ModelReading readout={readout} act={act} />}
      </div>
      {operating.stale ? <p className="hint">From before the last change.</p> : null}
      <dl>
        {rows.map((row) => (
          <div key={row.title} title={row.hint}>
            <dt>{row.title}</dt>
            <dd>
              {row.held === undefined ? (
                row.text
              ) : (
                <span className="held" role="img" aria-label={row.held} title={row.held}>
                  ⊘
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>
      {readout === undefined || readout.terminals.length === 0 ? null : (
        <p className="hint">A current is positive into its terminal.</p>
      )}
      {readout === undefined ? null : <AllValues readout={readout} />}
    </section>
  );
}
