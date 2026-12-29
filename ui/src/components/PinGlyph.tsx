import { Ink } from "../model/Ink";
import type { OpenPin } from "../model/OpenPins";
import type { WireType } from "../model/WireTypes";

/** How much larger the arrowhead of a bus is, as its wire is thicker. */
const WIDE = 1.45;

/** The mark of an open pin, which says what it is when pointed at. */
export function PinGlyph(props: { pin: OpenPin; type: WireType | undefined }) {
  const { pin, type } = props;
  const [x, y] = pin.at;
  const size = pin.width > 1 ? WIDE : 1;
  return (
    <g
      className={`pin ${pin.form}${pin.width > 1 ? " bus" : ""}${pin.faulty ? " faulty" : ""}`}
      data-pin={pin.id}
      style={Ink.wire(type, pin.width)}
      transform={`translate(${String(x)} ${String(y)})`}
    >
      <title>{pin.words}</title>
      <circle className="pin-reach" r={0.45} />
      <g className="pin-mark">
        {pin.faulty ? <circle className="pin-fault" r={0.55} /> : null}
        {pin.form === "dot" ? (
          <circle className="mark terminal" r={0.26} />
        ) : (
          <path
            className="mark terminal"
            d="M-0.32 -0.32 L0.34 0 L-0.32 0.32 Z"
            transform={`rotate(${String(pin.pointing)}) scale(${String(size)})`}
          />
        )}
      </g>
    </g>
  );
}
