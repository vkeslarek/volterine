import { ChevronDown, ChevronUp, Minus, Plus } from "lucide-react";

/** A value stepped down or up, as a knob of an instrument; without words for it, two arrows. */
export function ScopeSteps(props: { name: string; said?: string; step: (direction: 1 | -1) => void }) {
  const { name, said, step } = props;
  return (
    <span className="scope-steps" role="group" aria-label={name}>
      <button
        type="button"
        aria-label={`less ${name}`}
        onClick={() => {
          step(-1);
        }}
      >
        {said === undefined ? <ChevronDown size={12} /> : <Minus size={12} />}
      </button>
      {said === undefined ? null : (
        <span
          className="mono"
          onWheel={(event) => {
            step(event.deltaY > 0 ? 1 : -1);
          }}
        >
          {said}
        </span>
      )}
      <button
        type="button"
        aria-label={`more ${name}`}
        onClick={() => {
          step(1);
        }}
      >
        {said === undefined ? <ChevronUp size={12} /> : <Plus size={12} />}
      </button>
    </span>
  );
}
