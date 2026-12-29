/** How much a turn of the wheel zooms: the same for a notch of a wheel in every web view. */

/** What a whole notch magnifies by. */
export const NOTCH_FACTOR = 1.25;

/** The pixels of a turn that are a whole notch where the web view's own notch is not known. */
const NOTCH_PIXELS = 100;

/** The pixels of a notch in Chromium outside Windows. */
const CHROMIUM_PIXELS = 120;

/** From this share of a notch on, a turn is of a wheel and counts whole notches. */
const WHEEL = 0.75;

/** The most notches one event holds: a web view that is late gives those that wait as one. */
const MOST = 4;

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
   * height to the power of two thirds; the others give a hundred pixels or more.
   */
  public static notch(agent: string, height: number): number {
    if (agent.includes("Chrome/")) {
      return agent.includes("Windows") ? NOTCH_PIXELS : CHROMIUM_PIXELS;
    }
    return agent.includes("AppleWebKit") && height > 0 ? Math.min(NOTCH_PIXELS, height ** (2 / 3)) : NOTCH_PIXELS;
  }

  /**
   * The logarithm of what `turn` magnifies by, a notch being `notch` pixels: the whole notches of a wheel, and of a
   * small turn, as of a touchpad, its share of one.
   */
  public static zoom({ delta, mode, pinch }: Turn, notch: number): number {
    const whole = Math.log(NOTCH_FACTOR);
    const notches = Math.abs(delta) / (mode === 1 ? NOTCH_LINES : mode === 2 ? 1 : notch);
    const wheel = notches >= WHEEL;
    const size = wheel ? whole * Math.min(MOST, Math.round(notches)) : whole * notches;
    // Ctrl with a wheel comes as a pinch too, of whole notches.
    return -Math.sign(delta) * (pinch && mode === 0 && !wheel ? Math.min(whole, Math.abs(delta) * PINCH) : size);
  }
}
