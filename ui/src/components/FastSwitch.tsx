import { useStudio } from "../hooks/useStudio";
import type { RunSettings } from "../model/Design";
import { Fast } from "../model/Fast";

/** What each position of the switch is called and keeps. */
const CHOICES = [
  { fast: false, label: "Precise", hint: "Every edge and every ringing is followed. Ctrl+Shift+F" },
  {
    fast: true,
    label: "Fast",
    hint: "Switching instants, duties and averages hold; what is shorter than the smallest detail is not drawn. Ctrl+Shift+F",
  },
];

/** The switch between a precise and a fast transient; off with no drawing, or one whose run does no transient. */
export function FastSwitch(props: { settings: RunSettings | undefined }) {
  const studio = useStudio();
  const { settings } = props;
  const applies = settings !== undefined && Fast.applies(settings);
  return (
    <span className="values-switch" role="radiogroup" aria-label="Precise or fast">
      {CHOICES.map((choice) => (
        <button
          key={choice.label}
          type="button"
          role="radio"
          aria-checked={applies && Fast.chosen(settings) === choice.fast}
          title={applies || settings === undefined ? choice.hint : "Only a transient runs fast"}
          disabled={!applies}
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
