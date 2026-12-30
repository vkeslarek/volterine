/** A value that goes a step down or up. */
export function ScopeSteps(props: { name: string; said: string; step: (direction: 1 | -1) => void }) {
  const { name, said, step } = props;
  return (
    <span className="scope-steps" role="group" aria-label={name}>
      <button
        type="button"
        aria-label={`Less ${name}`}
        onClick={() => {
          step(-1);
        }}
      >
        −
      </button>
      <span className="mono">{said}</span>
      <button
        type="button"
        aria-label={`More ${name}`}
        onClick={() => {
          step(1);
        }}
      >
        +
      </button>
    </span>
  );
}
