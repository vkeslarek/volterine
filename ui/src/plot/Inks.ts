/** The colours of the theme as the browser computes them: canvases take colours, not variables. */

import type { Ink } from "./Picture";

/** The variables of the colours of curves, in their order. */
const TRACES = ["--accent", "--ana", "--dig", "--warn", "--trace-5", "--trace-6"];

/** What a plot is drawn with. */
export interface Inks {
  readonly ink: Ink;
  readonly colours: readonly string[];
}

/** Reading the theme. */
export class Theme {
  /** The inks under `element`, resolved to colours. */
  public static inks(element: HTMLElement): Inks {
    const probe = element.ownerDocument.createElement("span");
    element.append(probe);
    const resolved = (name: string): string => {
      probe.style.color = `var(${name})`;
      return getComputedStyle(probe).color;
    };
    const colours = TRACES.map(resolved);
    const family = getComputedStyle(element).getPropertyValue("--font-mono");
    const ink = { text: resolved("--muted"), line: resolved("--line"), font: `11px ${family}` };
    probe.remove();
    return { ink, colours };
  }
}
