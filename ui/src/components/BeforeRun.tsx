import { useStudio, useView } from "../hooks/useStudio";
import type { RunSettings } from "../model/Design";
import { Forms } from "../model/Forms";
import { Said } from "./Said";

/** What is known of a run before it is started, each with what would mend it. */
export function BeforeRun(props: { settings: RunSettings }) {
  const studio = useStudio();
  const stimulus = useView((state) => state.stimulus);
  const smallSignal = Forms.ticked(props.settings).some((analysis) => analysis === "ac" || analysis === "noise");
  if (stimulus === undefined || !smallSignal) {
    return null;
  }
  return (
    <div className="before-run">
      <p className="note">
        <Said words={stimulus.message} />
      </p>
      {stimulus.offers.map((offer) => (
        <button
          key={offer.component}
          type="button"
          onClick={() => {
            studio.editing.param(offer.component, offer.param, offer.value, false);
            studio.runner.refill();
          }}
        >
          {offer.title}
        </button>
      ))}
    </div>
  );
}
