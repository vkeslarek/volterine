/**
 * What an edit that adds or takes terminals may not do: touch a net it was not asked to touch, or take a terminal that
 * something is on.
 */

import { Catalog } from "./Catalog";
import { Connectivity } from "./Connectivity";
import type { Component } from "./Design";
import { Fields, type Naming } from "./Fields";
import { Geometry } from "./Geometry";
import { Keys } from "./Keys";
import { Sheet } from "./Sheet";

/** The checks of such edits. */
export class Resizing {
  /**
   * Whether the terminals of `before` are joined in `after` as they were, and those `after` has more are alone, but for
   * the pair `joined`, which may join.
   */
  public static keeps(before: Sheet, after: Sheet, joined: readonly string[] = []): boolean {
    const [was, is] = [Connectivity.of(before), Connectivity.of(after)];
    const known = [...was.terminalNets().keys()].filter((id) => is.netOfTerminal(id) !== undefined);
    const added = [...is.terminalNets().keys()].filter((id) => was.netOfTerminal(id) === undefined);
    return [...known, ...added].every((id) =>
      is
        .terminalsOf(is.netOfTerminal(id) ?? "")
        .filter((other) => other !== id)
        .every(
          (other) =>
            (was.netOfTerminal(id) !== undefined && was.netOfTerminal(other) === was.netOfTerminal(id)) ||
            (Resizing.paired(was, joined, id) && Resizing.paired(was, joined, other)),
        ),
    );
  }

  /** Whether `id` is one of the pair `joined`, or on the net of one of them. */
  private static paired(was: Connectivity, joined: readonly string[], id: string): boolean {
    const net = was.netOfTerminal(id);
    return joined.includes(id) || (net !== undefined && joined.some((each) => was.netOfTerminal(each) === net));
  }

  /** Whether something is on the terminal of `sheet` at `at`: a wire, a mark, a probe or another terminal. */
  private static used(sheet: Sheet, id: string): boolean {
    const terminal = sheet.terminals().find((each) => each.id === id);
    if (terminal === undefined) {
      return false;
    }
    const { at } = terminal;
    const { design } = sheet;
    return (
      design.wires.some((wire) => Geometry.liesOn(wire, at)) ||
      sheet.marks().some((mark) => Geometry.same(mark, at)) ||
      sheet.terminals().some((other) => other.id !== id && Geometry.same(other.at, at)) ||
      design.probes.some((probe) => probe.terminal === id || (probe.at !== undefined && Geometry.same(probe.at, at)))
    );
  }

  /** `component` with `value` terminals on its repeated port, or why it cannot have them. */
  public static resized(sheet: Sheet, component: Component, value: string): Naming {
    const repeats = sheet.catalog.part(component.part)?.repeats;
    if (repeats === undefined) {
      return { fault: "This part has a fixed number of terminals." };
    }
    const count = Catalog.counted(value);
    if (!Number.isInteger(count) || count < repeats.least || count > repeats.most) {
      return { fault: `${repeats.title} goes from ${String(repeats.least)} to ${String(repeats.most)}.` };
    }
    const changed = { ...component, params: Fields.withParam(component.params, repeats.param, value.trim()) };
    const after = new Sheet(Fields.replaced(sheet.design, changed), sheet.catalog);
    const left = new Set(after.terminals().map((terminal) => terminal.id));
    const lost = sheet.catalog.terminals(component).find(({ id }) => !left.has(id) && Resizing.used(sheet, id));
    if (lost !== undefined) {
      return { fault: `\`${lost.id}\` is connected: remove what is on it first.` };
    }
    if (!Resizing.keeps(sheet, after)) {
      return { fault: "Something lies where the new terminal would be." };
    }
    return { design: after.design, keys: [Keys.component(changed)] };
  }
}
