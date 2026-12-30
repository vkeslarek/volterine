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

/** What a notch of a mouse wheel magnifies a plot by: gentler than on the sheet, whose curves stretch less. */
export const PLOT_NOTCH_FACTOR = 1.12;

/** The pixels a swipe of a touchpad turns to magnify a plot twice over: about a swipe from one edge of it to the other. */
export const PLOT_SWIPE_DOUBLES = 1000;

/** The most one swipe magnifies a plot by, its inertia included. */
const PLOT_SWIPE_MOST = 4;

/** The most steps one swipe takes a value with steps. */
const SWIPE_STEPS = 4;

/** The least milliseconds between two steps of a swipe. */
const STEP_PAUSE = 80;

/** Milliseconds without a turn after which the next one starts anew. */
const PAUSE = 200;

/** Events of a touchpad come closer than this many milliseconds. */
const QUICK = 40;

/** How near a whole multiple the turns of a wheel are of one another. */
const EXACT = 0.01;

/** A turn and when it came, in milliseconds. */
export interface TimedTurn extends Turn {
  readonly time: number;
}

/** What a turn is, seen in the stream of them. */
export interface Read {
  /** The way of the turn: -1, 0 or 1, as the sign of its `delta`. */
  readonly way: number;
  /** Its size in notches. */
  readonly notches: number;
  /** Whether it is a notch of a wheel; else it is a share of a swipe, or of a fine wheel. */
  readonly detent: boolean;
  /** Whether a new swipe or turn starts with it: after a pause, or the other way. */
  readonly fresh: boolean;
}

/**
 * The turns over one element, which tell a wheel from a touchpad as no single one does: a wheel turns a notch or whole
 * multiples of the one before, a touchpad by sizes that vary and follow close on one another.
 */
export class WheelStream {
  /** The turn before this one. */
  private last: { readonly time: number; readonly size: number; readonly way: number } | undefined;
  /** Whether what goes on was seen to be no wheel. */
  private swiping = false;

  /** Takes `turn`, a notch being `notch` pixels. */
  public read({ delta, mode, time }: TimedTurn, notch: number): Read {
    const way = Math.sign(delta);
    const size = Math.abs(delta);
    const notches = size / (mode === 1 ? NOTCH_LINES : mode === 2 ? 1 : notch);
    const before = this.last;
    const fresh = before === undefined || time - before.time > PAUSE || way !== before.way;
    const swiping = !fresh && this.swiping;
    const detent =
      mode !== 0 ||
      (!swiping &&
        notches >= WHEEL &&
        (fresh || time - before.time > QUICK || WheelStream.multiple(size, before.size)));
    this.swiping = !detent;
    this.last = { time, size, way };
    return { way, notches, detent, fresh };
  }

  /** Whether the larger of two sizes is a whole number of the smaller. */
  private static multiple(one: number, other: number): boolean {
    const ratio = Math.max(one, other) / Math.min(one, other);
    return Math.abs(ratio - Math.round(ratio)) <= EXACT * ratio;
  }
}

/** The wheel and the touchpad over a plot, as a zoom. */
export class PlotWheel {
  /** The turns over it. */
  private readonly stream = new WheelStream();
  /** The logarithm the swipe under way has magnified by. */
  private swiped = 0;

  /** The logarithm of what `turn` magnifies by, a notch being `notch` pixels. */
  public zoom(turn: TimedTurn, notch: number): number {
    const { way, notches, detent, fresh } = this.stream.read(turn, notch);
    if (fresh) {
      this.swiped = 0;
    }
    if (detent) {
      return -way * Math.log(PLOT_NOTCH_FACTOR) * Math.min(MOST, Math.max(1, Math.round(notches)));
    }
    // A pinch is meant as far as the fingers go: it is the sheet's.
    if (turn.pinch) {
      return Wheel.zoom(turn, notch);
    }
    const share = (Math.LN2 * Math.abs(turn.delta)) / PLOT_SWIPE_DOUBLES;
    const taken = Math.min(share, Math.log(PLOT_SWIPE_MOST) - this.swiped);
    this.swiped += taken;
    return -way * taken;
  }
}

/** The wheel and the touchpad over a value with steps: a knob of the scope, its screen and its axes. */
export class StepWheel {
  /** The turns over it. */
  private readonly stream = new WheelStream();
  /** The notches a swipe has turned since its last step. */
  private gathered = 0;
  /** The steps the swipe under way has taken. */
  private taken = 0;
  /** When it took the last. */
  private stepped = -STEP_PAUSE;

  /** The step `turn` takes: 1 the way of a positive `delta`, -1 the other, 0 none. */
  public step(turn: TimedTurn, notch: number): 1 | -1 | 0 {
    const { way, notches, detent, fresh } = this.stream.read(turn, notch);
    if (way === 0) {
      return 0;
    }
    if (fresh) {
      this.gathered = 0;
      this.taken = 0;
    }
    const step = way > 0 ? 1 : -1;
    // A notch of a mouse is one step, always.
    if (detent) {
      this.stepped = turn.time;
      return step;
    }
    this.gathered += notches;
    if (this.gathered < 1 || turn.time - this.stepped < STEP_PAUSE || this.taken >= SWIPE_STEPS) {
      return 0;
    }
    // What a swipe turned beyond the step is let go, so that its inertia does not run on.
    this.gathered = 0;
    this.taken += 1;
    this.stepped = turn.time;
    return step;
  }
}
