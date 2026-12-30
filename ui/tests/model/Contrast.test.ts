import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { Contrast } from "../../src/model/Contrast";

/** The colours of the stylesheet's tokens, in the theme `theme`: 0 for light, 1 for dark. */
class Tokens {
  public static colour(name: string, theme: 0 | 1): string {
    const css = readFileSync(new URL("../../src/theme.css", import.meta.url), "utf8");
    const written = new RegExp(`--${name}: light-dark\\((#[0-9a-f]{6}), (#[0-9a-f]{6})\\);`).exec(css);
    const colour = written?.[theme + 1];
    if (colour === undefined) {
      throw new Error(`no colour is written for --${name}`);
    }
    return colour;
  }
}

describe("the colours of the stylesheet", () => {
  it("are told apart on the grounds they stand on, in both themes", () => {
    const pairs = [
      ["fg", "accent-soft"],
      // The red of errors on every ground it stands on: the page, a panel, a note and code.
      ["error", "bg"],
      ["error", "surface"],
      ["error", "accent-soft"],
      ["error", "code-bg"],
    ] as const;
    for (const theme of [0, 1] as const) {
      for (const [ink, ground] of pairs) {
        expect(Contrast.ratio(Tokens.colour(ink, theme), Tokens.colour(ground, theme)), ink).toBeGreaterThanOrEqual(
          4.5,
        );
      }
    }
  });
});
