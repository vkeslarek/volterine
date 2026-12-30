import { ArrowLeftRight, Check, X } from "lucide-react";

import { useStudio, useView } from "../hooks/useStudio";
import { Offers } from "../model/Offered";
import type { Sheet } from "../model/Sheet";
import type { Viewport } from "../model/Viewport";

/** Beside the ghost of a converter: its name, and the buttons that place it, show the next one and close. */
export function OfferBar(props: { sheet: Sheet; viewport: Viewport }) {
  const studio = useStudio();
  const offer = useView((state) => (state.tool.kind === "wire" ? state.tool.offer : undefined));
  const area = useView((state) => state.area);
  const bar = offer === undefined ? undefined : Offers.bar(props.sheet, offer, props.viewport, area);
  if (bar === undefined) {
    return null;
  }
  const [x, y] = bar.at;
  return (
    <div
      className={bar.below ? "offer-bar below" : "offer-bar"}
      role="toolbar"
      aria-label="Converter offered"
      style={{ left: `clamp(8rem, ${String(x)}px, calc(100% - 8rem))`, top: y }}
      // The keys stay with the sheet, so that Enter and Esc do what they did before the click.
      onPointerDown={(event) => {
        event.preventDefault();
      }}
    >
      <span>{bar.title}</span>
      <button
        className="icon"
        type="button"
        aria-label="Place"
        title="Place (Enter)"
        onClick={() => studio.pointing.accept()}
      >
        <Check size={15} />
      </button>
      {bar.more ? (
        <button
          className="icon"
          type="button"
          aria-label="Next"
          title="Other converter (Tab)"
          onClick={() => studio.pointing.another()}
        >
          <ArrowLeftRight size={15} />
        </button>
      ) : null}
      <button
        className="icon"
        type="button"
        aria-label="Close"
        title="Back to the wire (Esc)"
        onClick={() => {
          studio.pointing.cancel();
        }}
      >
        <X size={15} />
      </button>
    </div>
  );
}
