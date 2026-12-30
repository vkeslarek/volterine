import { X } from "lucide-react";

import type { Channel } from "../../model/Instrument";
import { Quantity } from "../../model/Quantity";
import { Scope, type ChannelScale } from "../../model/Scope";
import { ScopeSteps } from "./ScopeSteps";

/** A channel: its name, which gives it the trigger, its units a division and its position, in its colour. */
export function ScopeChannelRow(props: {
  channel: Channel;
  scale: ChannelScale;
  colour: string;
  triggers: boolean;
  pick: () => void;
  rescale: (change: Partial<ChannelScale>) => void;
  remove: () => void;
}) {
  const { channel, scale, colour, triggers, pick, rescale, remove } = props;
  const { name, signal, digital } = channel;
  return (
    <div className="scope-channel" style={{ borderColor: colour }} role="group" aria-label={name}>
      <button type="button" className="scope-name" style={{ color: colour }} aria-pressed={triggers} onClick={pick}>
        {name}
      </button>
      <button type="button" aria-label={`take ${name} off`} onClick={remove}>
        <X size={12} />
      </button>
      {digital ? null : (
        <>
          <ScopeSteps
            name={`${name} units per division`}
            said={`${Quantity.written(scale.per, signal.unit)}/div`}
            step={(direction) => {
              rescale({ per: Scope.next(scale.per, direction) });
            }}
          />
          <ScopeSteps
            name={`${name} position`}
            said="pos"
            step={(direction) => {
              rescale({ at: scale.at - (direction * scale.per) / 2 });
            }}
          />
        </>
      )}
    </div>
  );
}
