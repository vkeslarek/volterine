/** The text under a component's name: the values that matter most, with their units. */

import type { Catalog } from "./Catalog";
import type { Component, Params } from "./Design";

/** A value's number and its SPICE suffix. */
const VALUE = /^([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)([TGMkmunpfa])?$/;

/** Captions of components. */
export class Caption {
  /**
   * The lines under `component`: the model when it is not the part's own, then what the catalog says to show of its
   * params, or of its waveform's when it has one. They are one line unless the part stacks them.
   */
  public static lines(component: Component, catalog: Catalog): string[] {
    const part = catalog.part(component.part);
    if (part === undefined) {
      return [];
    }
    const { waveform } = component;
    const phrases = waveform === undefined ? part.caption : (catalog.data.waveforms.captions[waveform.model] ?? []);
    const params = waveform === undefined ? component.params : waveform.params;
    const model = component.model === part.models[0] ? [] : [component.model];
    const numbering =
      waveform === undefined ? [] : part.caption.filter((phrase) => Caption.numbers(phrase, part.numbered));
    const said = [
      ...model,
      ...numbering.flatMap((phrase) => Caption.phrase(phrase, component.params, "")),
      ...phrases.flatMap((phrase) => Caption.phrase(phrase, params, part.signal ?? "")),
    ];
    return part.stacked ? said : [said.join(" ").replace(/,$/, "")];
  }

  /** Whether a phrase writes the part's number, which it keeps under any waveform. */
  private static numbers(phrase: string, numbered: string | undefined): boolean {
    return numbered !== undefined && phrase.includes(`{${numbered}:`);
  }

  /**
   * A phrase with its values put in; nothing when one of them is not set, or when one written `{name?:unit}` is not set
   * or is nought.
   */
  private static phrase(phrase: string, params: Params, signal: string): string[] {
    const holes = /\{(\w+)(\??):([^}]*)\}/g;
    const left = [...phrase.matchAll(holes)].some(([, name = "", needed]) => {
      const text = params[name];
      return text === undefined || (needed === "?" && Number(VALUE.exec(text)?.[1]) === 0);
    });
    if (left) {
      return [];
    }
    return [
      phrase.replace(holes, (_, name: string, __: string, unit: string) => {
        return Caption.value(params[name] ?? "", unit === "*" ? signal : unit);
      }),
    ];
  }

  /** `1k` in ohms as `1 kΩ`; a value without a unit, or that is no number, stays as written. */
  private static value(text: string, unit: string): string {
    const [, number, suffix = ""] = VALUE.exec(text) ?? [];
    if (unit === "") {
      return text;
    }
    return number === undefined ? `${text} ${unit}` : `${number} ${suffix === "u" ? "µ" : suffix}${unit}`;
  }
}
