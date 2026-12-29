/** How much a turn of the wheel zooms: the same for a notch of a wheel in every web view. */

/** What a whole notch magnifies by. */
export const NOTCH_FACTOR = 1.25;

/** The pixels of a turn that are a whole notch where the web view's own notch is not known. */
const NOTCH_PIXELS = 100;

/** The lines of a notch, where turns are counted in lines. */
const NOTCH_LINES = 3;

/** What a turn of one pixel magnifies by in a pinch, as a logarithm. */
const PINCH = 0.01;

/** What is read of a wheel event. */
export interface Turn {
  readonly delta: number;
  /** 0 counts pixels, 1 lines, 2 pages. */
  readonly mode: number;
  /** Whether it is a pinch, which web views give as a turn with Ctrl held. */
  readonly pinch: boolean;
}

/** Reading the wheel. */
export class Wheel {
  /**
   * The pixels of one notch of a mouse wheel in the web view of `agent`, `height` pixels high. WebKitGTK scrolls the
   * height to the power of two thirds; the others give about a hundred pixels or more.
   */
  public static notch(agent: string, height: number): number {
    const webkit = agent.includes("AppleWebKit") && !agent.includes("Chrome/");
    return webkit && height > 0 ? Math.min(NOTCH_PIXELS, height ** (2 / 3)) : NOTCH_PIXELS;
  }

  /**
   * The logarithm of what `turn` magnifies by, a notch being `notch` pixels: at most a notch for one event, and a small
   * turn, as of a touchpad, its share of one.
   */
  public static zoom({ delta, mode, pinch }: Turn, notch: number): number {
    const whole = Math.log(NOTCH_FACTOR);
    const scale = mode === 1 ? whole / NOTCH_LINES : mode === 2 ? whole : pinch ? PINCH : whole / notch;
    return Math.max(-whole, Math.min(whole, -delta * scale));
  }
}
