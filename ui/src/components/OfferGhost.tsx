import type { Offered } from "../model/Offered";
import type { Sheet } from "../model/Sheet";
import { Offers } from "../model/Offered";
import { PlacedPart } from "./Parts";

/** The converter at a wire's end before it is placed: the part with its two wires, and the key that takes it. */
export function OfferGhost(props: { sheet: Sheet; offer: Offered }) {
  const { sheet, offer } = props;
  const converted = Offers.current(offer);
  if (converted === undefined) {
    return null;
  }
  const { component } = converted;
  // The frame goes a unit further down, past the value written under the part.
  const box = sheet.catalog.bounds(component);
  const laid = Offers.laid(sheet, converted);
  return (
    <g className="offer">
      {laid.map((wire) => (
        <line key={wire.join()} className="wire drawing" x1={wire[0]} y1={wire[1]} x2={wire[2]} y2={wire[3]} />
      ))}
      <rect
        className="offer-frame"
        x={box[0] - 0.4}
        y={box[1] - 0.4}
        width={box[2] - box[0] + 0.8}
        height={box[3] - box[1] + 1.8}
        rx={0.4}
      />
      <g className="ghost">
        <PlacedPart catalog={sheet.catalog} component={component} state="" />
      </g>
      <text className="offer-say" x={(box[0] + box[2]) / 2} y={box[1] - 2}>
        {`${sheet.catalog.part(component.part)?.title ?? ""} · Enter`}
      </text>
    </g>
  );
}
