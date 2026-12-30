import { useRef } from "react";

import type { Picture } from "../../hooks/useScope";
import { useStepWheel } from "../../hooks/useStepWheel";
import type { Channel } from "../../model/Instrument";
import { DIVISIONS, Scope, type ChannelScale } from "../../model/Scope";
import { Pen } from "./Pen";

/**
 * The screen of a scope: its graticule, its traces and the level of its trigger, which is dragged; a drag elsewhere
 * moves through what is kept.
 */
export function ScopeScreen(props: {
  picture: Picture | undefined;
  channels: readonly Channel[];
  scaled: (key: string) => ChannelScale;
  colour: (place: number) => string;
  level: number;
  source: string | undefined;
  relevel: (level: number) => void;
  retime: (direction: 1 | -1) => void;
  pan: (divisions: number) => void;
}) {
  const { picture, channels, scaled, colour, level, source, relevel, retime, pan } = props;
  const box = useRef<SVGSVGElement>(null);
  const from = useRef<number | undefined>(undefined);
  const wheel = useStepWheel(retime);
  const drag = (clientY: number) => {
    const held = box.current?.getBoundingClientRect();
    if (held !== undefined && source !== undefined) {
      const down = ((clientY - held.top) / held.height) * DIVISIONS.up;
      relevel(Number(Scope.value(scaled(source), down).toPrecision(3)));
    }
  };
  const at = source === undefined ? undefined : Scope.down(scaled(source), level);
  return (
    <svg
      ref={box}
      className="scope-screen"
      role="img"
      aria-label="Scope screen"
      data-run={picture?.run}
      data-from={picture?.screen.from}
      data-to={picture?.screen.to}
      data-fired={picture?.screen.fired}
      viewBox={`0 0 ${String(DIVISIONS.across)} ${String(DIVISIONS.up)}`}
      preserveAspectRatio="none"
      onWheel={wheel}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        from.current = event.clientX;
      }}
      onPointerUp={(event) => {
        const width = event.currentTarget.getBoundingClientRect().width;
        const moved = from.current === undefined ? 0 : (event.clientX - from.current) / width;
        from.current = undefined;
        if (Math.abs(moved) > 0.01) {
          pan(-moved * DIVISIONS.across);
        }
      }}
    >
      {Array.from({ length: DIVISIONS.across - 1 }, (_, place) => (
        <line key={`x${String(place)}`} className="grid" x1={place + 1} x2={place + 1} y1={0} y2={DIVISIONS.up} />
      ))}
      {Array.from({ length: DIVISIONS.up - 1 }, (_, place) => (
        <line key={`y${String(place)}`} className="grid" x1={0} x2={DIVISIONS.across} y1={place + 1} y2={place + 1} />
      ))}
      {channels.map((channel) => {
        const trace = picture?.traces.get(channel.key);
        return trace === undefined || picture === undefined || channel.digital ? null : (
          <path
            key={channel.key}
            className="trace"
            stroke={colour(channel.colour)}
            d={Pen.path(trace, picture.screen, scaled(channel.key))}
          />
        );
      })}
      {at === undefined ? null : <line className="level" x1={0} x2={DIVISIONS.across} y1={at} y2={at} />}
      {at === undefined ? null : (
        <line
          className="level-grip"
          x1={0}
          x2={DIVISIONS.across}
          y1={at}
          y2={at}
          onPointerDown={(event) => {
            event.stopPropagation();
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
              drag(event.clientY);
            }
          }}
        />
      )}
    </svg>
  );
}
