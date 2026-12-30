import { useStepWheel } from "../../hooks/useStepWheel";
import { DIVISIONS, Scope, type ChannelScale, type Screen } from "../../model/Scope";

/** The values of the channel the trigger watches, at every other line of the graticule; the wheel changes its units. */
export function ScopeValues(props: {
  scale: ChannelScale | undefined;
  unit: string;
  colour: string;
  step: (direction: 1 | -1) => void;
}) {
  const { scale, unit, colour, step } = props;
  const wheel = useStepWheel(step);
  return (
    <div className="scope-values mono" style={{ color: colour }} onWheel={wheel}>
      {scale === undefined
        ? null
        : Scope.labels(
            Array.from({ length: DIVISIONS.up / 2 + 1 }, (_, place) => Scope.value(scale, place * 2)),
            2 * scale.per,
            unit,
          ).map((label, place) => <span key={place}>{label}</span>)}
    </div>
  );
}

/** The time at every other line, from the trigger or else from the right edge; the wheel changes the time a division. */
export function ScopeTimes(props: { screen: Screen | undefined; step: (direction: 1 | -1) => void }) {
  const { screen, step } = props;
  const wheel = useStepWheel(step);
  return (
    <div className="scope-times mono" onWheel={wheel}>
      {screen === undefined ? null : Scope.times(screen).map((label, place) => <span key={place}>{label}</span>)}
    </div>
  );
}
