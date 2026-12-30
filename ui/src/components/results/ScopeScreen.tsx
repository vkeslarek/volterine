import { useRef } from "react";

import type { Channel, Picture } from "../../hooks/useScope";
import { DIVISIONS, Scope, type ChannelScale, type Screen } from "../../model/Scope";
import type { Trace } from "../../plot/Trace";

/** The path of a trace on a screen of `DIVISIONS`. */
class Pen {
  public static path(trace: Trace, screen: Screen, scale: ChannelScale): string {
    const point = (at: number, value: number) =>
      `${Scope.across(screen, at).toFixed(4)} ${Scope.down(scale, value).toFixed(4)}`;
    if (trace.kind === "samples") {
      return Array.from(trace.y, (value, place) =>
        Number.isFinite(value) ? `${place === 0 ? "M" : "L"}${point(trace.x[place] ?? 0, value)}` : "",
      ).join("");
    }
    const { from, to } = trace.span;
    return Array.from(trace.least, (least, place) => {
      const greatest = trace.greatest[place] ?? least;
      const at = from + ((place + 0.5) / trace.least.length) * (to - from);
      return Number.isFinite(least) ? `${place === 0 ? "M" : "L"}${point(at, least)}L${point(at, greatest)}` : "";
    }).join("");
  }
}

/** The screen of a scope: its divisions, its traces and the level of its trigger, which is dragged. */
export function ScopeScreen(props: {
  picture: Picture | undefined;
  channels: readonly Channel[];
  scaled: (key: string) => ChannelScale;
  colour: (place: number) => string;
  level: number;
  source: string | undefined;
  relevel: (level: number) => void;
  retime: (direction: 1 | -1) => void;
}) {
  const { picture, channels, scaled, colour, level, source, relevel, retime } = props;
  const box = useRef<SVGSVGElement>(null);
  const drag = (clientY: number) => {
    const held = box.current?.getBoundingClientRect();
    if (held !== undefined && source !== undefined) {
      const down = ((clientY - held.top) / held.height) * DIVISIONS.up;
      relevel(Number(Scope.value(scaled(source), down).toPrecision(3)));
    }
  };
  const at = source === undefined ? 0 : Scope.down(scaled(source), level);
  return (
    <svg
      ref={box}
      className="scope-screen"
      role="img"
      aria-label="Scope screen"
      data-from={picture?.screen.from}
      data-to={picture?.screen.to}
      viewBox={`0 0 ${String(DIVISIONS.across)} ${String(DIVISIONS.up)}`}
      preserveAspectRatio="none"
      onWheel={(event) => {
        retime(event.deltaY > 0 ? 1 : -1);
      }}
    >
      {Array.from({ length: DIVISIONS.across - 1 }, (_, place) => (
        <line key={`x${String(place)}`} className="grid" x1={place + 1} x2={place + 1} y1={0} y2={DIVISIONS.up} />
      ))}
      {Array.from({ length: DIVISIONS.up - 1 }, (_, place) => (
        <line key={`y${String(place)}`} className="grid" x1={0} x2={DIVISIONS.across} y1={place + 1} y2={place + 1} />
      ))}
      {picture?.traces.map((trace, place) => {
        const channel = channels[place];
        return channel === undefined ? null : (
          <path
            key={channel.key}
            className="trace"
            stroke={colour(channel.colour)}
            d={Pen.path(trace, picture.screen, scaled(channel.key))}
          />
        );
      })}
      <line
        className="level"
        x1={0}
        x2={DIVISIONS.across}
        y1={at}
        y2={at}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            drag(event.clientY);
          }
        }}
      />
    </svg>
  );
}
