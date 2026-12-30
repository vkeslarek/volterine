/** A value stepped down or up, as a knob of an instrument. */
export function ScopeSteps(props: { name: string; said: string; step: (direction: 1 | -1) => void }) {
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
        -
      </button>
      <span
        className="mono"
        onWheel={(event) => {
          step(event.deltaY > 0 ? 1 : -1);
        }}
      >
        {said}
      </span>
      <button
        type="button"
        aria-label={`more ${name}`}
        onClick={() => {
          step(1);
        }}
      >
        +
      </button>
    </span>
  );
}
