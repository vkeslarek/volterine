import { useStudio } from "../hooks/useStudio";
import type { RunSettings } from "../model/Design";
import { Fast } from "../model/Fast";

/** What each position of the switch is called and keeps. */
const CHOICES = [
  { fast: false, label: "Precise", hint: "Every edge and every ringing is followed." },
  {
    fast: true,
    label: "Fast",
    hint: "Switching instants, duties and smoothed voltages hold; what is shorter than the smallest detail is not drawn.",
  },
];

/** The choice between a precise and a fast transient, among the settings of the simulation. */
export function FastSwitch(props: { settings: RunSettings }) {
  const studio = useStudio();
  const chosen = Fast.chosen(props.settings);
  return (
    <span className="values-switch" role="radiogroup" aria-label="Precise or fast">
      {CHOICES.map((choice) => (
        <button
          key={choice.label}
          type="button"
          role="radio"
          aria-checked={chosen === choice.fast}
          title={choice.hint}
          onClick={() => {
            studio.runner.hurry(choice.fast);
          }}
        >
          {choice.label}
        </button>
      ))}
    </span>
  );
}
