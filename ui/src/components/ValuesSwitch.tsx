import { useStudio, useView } from "../hooks/useStudio";
import { VALUES_SHOWN } from "../model/SheetValues";

/** What each position of the switch is called and says. */
const CHOICES = {
  off: { label: "Off", hint: "No values on the sheet" },
  voltages: { label: "V", hint: "Voltages of the operating point on the sheet" },
  all: { label: "V I", hint: "Voltages and currents of the operating point on the sheet" },
};

/** The switch of the operating point's values on the sheet. */
export function ValuesSwitch(props: { off: boolean }) {
  const studio = useStudio();
  const shown = useView((state) => state.values);
  return (
    <span className="values-switch" role="radiogroup" aria-label="Values on the sheet">
      <span className="caption">Values</span>
      {VALUES_SHOWN.map((choice) => (
        <button
          key={choice}
          type="button"
          role="radio"
          aria-checked={shown === choice}
          title={CHOICES[choice].hint}
          disabled={props.off}
          onClick={() => {
            studio.store.set({ values: choice });
          }}
        >
          {CHOICES[choice].label}
        </button>
      ))}
    </span>
  );
}
