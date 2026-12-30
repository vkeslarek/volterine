import { Quantity } from "../../model/Quantity";
import { DIVISIONS, Scope, type ChannelScale, type Screen } from "../../model/Scope";

/** The values of the channel the trigger watches, at every other line of the graticule; the wheel changes its units. */
export function ScopeValues(props: {
  scale: ChannelScale | undefined;
  unit: string;
  colour: string;
  step: (direction: 1 | -1) => void;
}) {
  const { scale, unit, colour, step } = props;
  return (
    <div
      className="scope-values mono"
      style={{ color: colour }}
      onWheel={(event) => {
        step(event.deltaY > 0 ? 1 : -1);
      }}
    >
      {scale === undefined
        ? null
        : Array.from({ length: DIVISIONS.up / 2 + 1 }, (_, place) => (
            <span key={place}>{Quantity.written(Scope.value(scale, place * 2), unit, 3)}</span>
          ))}
    </div>
  );
}

/** The time at every other line, from the trigger or else from the right edge; the wheel changes the time a division. */
export function ScopeTimes(props: { screen: Screen | undefined; step: (direction: 1 | -1) => void }) {
  const { screen, step } = props;
  return (
    <div
      className="scope-times mono"
      onWheel={(event) => {
        step(event.deltaY > 0 ? 1 : -1);
      }}
    >
      {screen === undefined
        ? null
        : Array.from({ length: DIVISIONS.across / 2 + 1 }, (_, place) => {
            const at = screen.from + ((screen.to - screen.from) * place * 2) / DIVISIONS.across;
            const from = at - (screen.fired ?? screen.to);
            const wide = screen.to - screen.from;
            return <span key={place}>{Quantity.written(Math.abs(from) < wide / 1000 ? 0 : from, "s", 3)}</span>;
          })}
    </div>
  );
}
