import { Scope, type ChannelScale, type Screen } from "../../model/Scope";
import type { Trace } from "../../plot/Trace";

/** The path of a trace over the divisions of a screen. */
export class Pen {
  /** The path of `trace`, in divisions of `screen` across and of `scale` down. */
  public static path(trace: Trace, screen: Screen, scale: ChannelScale): string {
    const point = (at: number, value: number) =>
      `${Scope.across(screen, at).toFixed(4)} ${Scope.down(scale, value).toFixed(4)}`;
    if (trace.kind === "samples") {
      let joined = false;
      return Array.from(trace.y, (value, place) => {
        const drawn = Number.isFinite(value);
        const move = drawn ? `${joined ? "L" : "M"}${point(trace.x[place] ?? 0, value)}` : "";
        joined = drawn;
        return move;
      }).join("");
    }
    const { from, to } = trace.span;
    let joined = false;
    return Array.from(trace.least, (least, place) => {
      const greatest = trace.greatest[place] ?? least;
      const at = from + ((place + 0.5) / trace.least.length) * (to - from);
      const drawn = Number.isFinite(least);
      const move = drawn ? `${joined ? "L" : "M"}${point(at, least)}L${point(at, greatest)}` : "";
      joined = drawn;
      return move;
    }).join("");
  }
}
