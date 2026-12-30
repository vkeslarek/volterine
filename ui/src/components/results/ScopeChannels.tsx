import type { Channel } from "../../hooks/useScope";
import { Quantity } from "../../model/Quantity";
import { Scope, type ChannelScale } from "../../model/Scope";
import { ScopeSteps } from "./ScopeSteps";

/** The units a division and the position of each channel of a scope. */
export function ScopeChannels(props: {
  channels: readonly Channel[];
  scaled: (key: string) => ChannelScale;
  colour: (place: number) => string;
  rescale: (key: string, change: Partial<ChannelScale>) => void;
}) {
  const { channels, scaled, colour, rescale } = props;
  return (
    <div className="scope-channels">
      {channels.map((each) => {
        const scale = scaled(each.key);
        return (
          <span key={each.key} className="scope-channel">
            <b style={{ color: colour(each.colour) }}>{each.name}</b>
            <ScopeSteps
              name={`${each.name} per division`}
              said={`${Quantity.written(scale.per, each.signal.unit, 3)}/div`}
              step={(direction) => {
                rescale(each.key, { per: Scope.next(scale.per, direction) });
              }}
            />
            <ScopeSteps
              name={`${each.name} position`}
              said="↕"
              step={(direction) => {
                rescale(each.key, { at: scale.at - direction * scale.per });
              }}
            />
          </span>
        );
      })}
    </div>
  );
}
