import { Ink } from "../model/Ink";
import type { OpenPin } from "../model/OpenPins";
import type { WireType } from "../model/WireTypes";

/** The arrowhead by the degrees it points at from the right: turned here, so that the mark is one shape. */
const HEADS: Readonly<Record<number, string>> = {
  0: "M-0.32 -0.32 L0.34 0 L-0.32 0.32 Z",
  90: "M0.32 -0.32 L0 0.34 L-0.32 -0.32 Z",
  180: "M0.32 0.32 L-0.34 0 L0.32 -0.32 Z",
  270: "M-0.32 0.32 L0 -0.34 L0.32 0.32 Z",
};

/** The mark of an open pin, which says what it is when pointed at. */
export function PinGlyph(props: { pin: OpenPin; type: WireType | undefined }) {
  const { pin, type } = props;
  const [x, y] = pin.at;
  const shape = `mark terminal pin-shape${pin.width > 1 ? " wide" : ""}`;
  return (
    <g
      className={`pin ${pin.form}${pin.width > 1 ? " bus" : ""}${pin.faulty ? " faulty" : ""}`}
      data-pin={pin.id}
      style={Ink.wire(type, pin.width)}
      transform={`translate(${String(x)} ${String(y)})`}
    >
      <title>{pin.words}</title>
      {pin.faulty ? <circle className="pin-fault pin-shape" r={0.55} /> : null}
      {pin.form === "dot" ? <circle className={shape} r={0.26} /> : <path className={shape} d={HEADS[pin.pointing]} />}
    </g>
  );
}
