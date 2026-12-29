/** The colours of the theme as the browser computes them: canvases take colours, not variables. */

import type { Ink } from "./Picture";

/** The variables of the colours of curves, in their order. */
const TRACES = ["--accent", "--ana", "--dig", "--warn", "--trace-5", "--trace-6"];

/** What a plot is drawn with. */
export interface Inks {
  readonly ink: Ink;
  readonly colours: readonly string[];
  /** The colour of the type of digital signals. */
  readonly level: string;
  /** What a picture taken out stands on. */
  readonly surface: string;
}

/** Reading the theme. */
export class Theme {
  /** The inks under `element`, resolved to colours; those of the light theme with `light`, whatever shows. */
  public static inks(element: HTMLElement, light = false): Inks {
    const probe = element.ownerDocument.createElement("span");
    // A class of the style sheet: the built sheet writes `light-dark` with variables that only its rules set.
    probe.className = light ? "light-inks" : "";
    element.append(probe);
    const resolved = (name: string): string => {
      probe.style.color = `var(${name})`;
      return getComputedStyle(probe).color;
    };
    const colours = TRACES.map(resolved);
    const surface = resolved("--surface");
    const level = resolved("--wire-digital");
    const family = getComputedStyle(element).getPropertyValue("--font-mono");
    const ink = { text: resolved("--muted"), line: resolved("--line"), font: `11px ${family}` };
    probe.remove();
    return { ink, colours, surface, level };
  }
}
