/**
 * What an edit that adds or takes terminals may not do: touch a net it was not asked to touch, or take a terminal that
 * something is on.
 */

import { Connectivity } from "./Connectivity";
import type { Part, Setting } from "./Catalog";
import type { Component } from "./Design";
import { Fields, type Naming } from "./Fields";
import { Geometry } from "./Geometry";
import { Keys } from "./Keys";
import { Sheet } from "./Sheet";
import { Sizing } from "./Sizing";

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

  /** Why `value` is beyond what `setting` allows; nothing when it is allowed. */
  public static beyond(setting: Setting, value: string): string | undefined {
    const number = Number(value);
    if (Number.isInteger(number) && number >= setting.least && number <= setting.most) {
      return undefined;
    }
    const why = setting.why === undefined ? "" : `: ${setting.why}`;
    return `${setting.title} goes from ${String(setting.least)} to ${String(setting.most)}${why}.`;
  }

  /**
   * `component` with `value` for the param `name` that shapes its terminals: the elements of its repeated port, its
   * groups, or the bits they share; or why it cannot have them.
   */
  public static resized(sheet: Sheet, component: Component, value: string, name?: string): Naming {
    const part = sheet.catalog.part(component.part);
    const repeats = part?.repeats;
    if (part === undefined || repeats === undefined) {
      return { fault: "This part has a fixed number of terminals." };
    }
    const param = name ?? repeats.param;
    let params = Fields.withParam(component.params, param, value.trim());
    if (param === repeats.groupsOf) {
      const bits = Number(value);
      const setting = part.settings?.find((each) => each.param === param);
      const fault = setting === undefined ? undefined : Resizing.beyond(setting, value);
      if (fault !== undefined) {
        return { fault };
      }
      params = Fields.withParam(params, repeats.param, new Sizing(part, component.params).regrouped(bits));
    }
    const changed = { ...component, params };
    const fault = Resizing.refusal(part, new Sizing(part, params), value, param);
    if (fault !== undefined) {
      return { fault };
    }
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

  /** What is wrong with `value` as the param that shapes the repeated port. */
  private static refusal(part: Part, sizing: Sizing, value: string, param: string): string | undefined {
    const { repeats } = part;
    if (repeats?.param !== param) {
      return undefined;
    }
    if (repeats.groupsOf !== undefined) {
      return Sizing.listed(value) === undefined ? sizing.groupsFault() : undefined;
    }
    const count = Sizing.counted(value);
    const whole = Number.isInteger(count) && count >= repeats.least && count <= repeats.most;
    const allowed = repeats.among ?? [];
    const among = allowed.length === 0 || allowed.includes(count);
    if (whole && among) {
      return undefined;
    }
    return allowed.length === 0
      ? `${repeats.title} goes from ${String(repeats.least)} to ${String(repeats.most)}.`
      : `${repeats.title} is one of ${allowed.join(", ")}.`;
  }
}
