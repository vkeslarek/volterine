import type { Picture } from "../../hooks/useScope";
import type { Channel } from "../../model/Instrument";
import { DIVISIONS } from "../../model/Scope";
import { Pen } from "./Pen";

/** The digital channels, each a lane of levels under the screen on the same time. */
export function ScopeLanes(props: {
  picture: Picture | undefined;
  channels: readonly Channel[];
  colour: (place: number) => string;
}) {
  const { picture, channels, colour } = props;
  return channels
    .filter((each) => each.digital)
    .map((channel) => {
      const trace = picture?.traces.get(channel.key);
      const most = 2 ** (channel.signal.bits ?? 1) - 1;
      return (
        <div key={channel.key} className="scope-lane">
          <span className="mono" style={{ color: colour(channel.colour) }}>
            {channel.name}
          </span>
          <svg viewBox={`0 0 ${String(DIVISIONS.across)} ${String(DIVISIONS.up)}`} preserveAspectRatio="none">
            {trace === undefined || picture === undefined ? null : (
              <path
                className="trace"
                stroke={colour(channel.colour)}
                d={Pen.path(trace, picture.screen, { per: most / (DIVISIONS.up - 2), at: most / 2 })}
              />
            )}
          </svg>
        </div>
      );
    });
}
