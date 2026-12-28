/** The line of text under a component's name: the value that says most about it. */

import type { Part } from "./Catalog";
import type { Component } from "./Design";

/** Captions of components. */
export class Caption {
  /** The value shown for `component`; empty when nothing was set. */
  public static of(component: Component, part: Part): string {
    const { waveform } = component;
    if (waveform !== undefined) {
      const values = Object.values(waveform.params).join(" ");
      return `${waveform.model} ${values.length > 24 ? "" : values}`.trim();
    }
    const value = part.common.map((name) => component.params[name]).find((text) => text !== undefined);
    if (value !== undefined) {
      return value;
    }
    return part.models.length > 1 ? component.model : "";
  }
}
