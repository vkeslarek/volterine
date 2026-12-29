import type { Device } from "../hooks/useValues";
import { DeviceRows } from "../model/DeviceRows";
import type { DeviceReadout } from "../model/ResultAnswers";

/** Where the reading of the model's values is, with a way to stop it or to try again. */
export function ModelReading(props: { readout: DeviceReadout; act: Device["act"] }) {
  const reading = DeviceRows.reading(props.readout);
  if (reading === undefined) {
    return null;
  }
  return (
    <p className="hint reading" role="status">
      <span title={reading.text}>{reading.text}</span>
      <button
        type="button"
        className="link"
        onClick={() => {
          props.act(reading.act);
        }}
      >
        {reading.act}
      </button>
    </p>
  );
}
