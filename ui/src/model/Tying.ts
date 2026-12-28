/** A part chosen while a wire is in hand: it lies with one terminal on the pointer and the wire ends there. */

import type { Part } from "./Catalog";
import type { Component } from "./Design";
import { Geometry, type Orientation, type Point } from "./Geometry";
import { Joining } from "./Joining";
import { Keys } from "./Keys";
import { Resizing } from "./Resizing";
import { Sheet, type Edited } from "./Sheet";

/** The wire a part in hand is tied to. */
export interface Tie {
  /** Where the wire comes from. */
  readonly from: Point;
  /** The port of the part that takes the wire. */
  readonly port: string;
  /** Whether the wire has laid a piece already, so that the part is the same step to undo. */
  readonly laid: boolean;
  /** Whether the person has turned or flipped the part, which then keeps how it lies. */
  readonly turned: boolean;
  /** Whether the wire reaches the terminal through a converter, offered once the part lies. */
  readonly through?: boolean;
}

/** The part as it lies with its terminal on the pointer. */
export class Tying {
  /**
   * The part with its terminal of `tie` at `pin`, lying as `orientation` says; unless the person turned it, the way
   * that has the terminal face the wire.
   */
  public static component(
    sheet: Sheet,
    part: Part,
    tie: Tie,
    pin: Point,
    orientation: Orientation,
  ): Component | undefined {
    const ways = tie.turned
      ? [orientation]
      : [orientation, ...[true, false].flatMap((mirror) => [0, 2, 1, 3].map((turn) => ({ turn, mirror })))];
    const laid = ways.flatMap((way) => {
      const sample = sheet.newComponent(part, [0, 0], way);
      const own = sheet.catalog.terminals(sample).find((terminal) => terminal.port === tie.port);
      return own === undefined ? [] : [{ component: { ...sample, at: Geometry.between(own.at, pin) }, offset: own.at }];
    });
    const [across, down] = Geometry.between(pin, tie.from);
    const level = Math.abs(across) >= Math.abs(down);
    // The terminal faces the wire along the longer way to where it comes from.
    const faces = laid.find(({ offset }) => (level ? offset[0] * across : offset[1] * down) > 0);
    return (faces ?? laid[0])?.component;
  }

  /** The part laid, not yet wired, with the point of its terminal; nothing when the nets would not stay as they were. */
  public static laid(sheet: Sheet, component: Component, tie: Tie): { edited: Edited; end: Point } | undefined {
    const { catalog, design } = sheet;
    const terminal = catalog.terminals(component).find((each) => each.port === tie.port);
    const added = new Sheet({ ...design, components: [...design.components, component] }, catalog);
    if (terminal === undefined || !Resizing.keeps(sheet, added)) {
      return undefined;
    }
    return { edited: { design: added.design, keys: [Keys.component(component)] }, end: terminal.at };
  }

  /** The part laid and the wire ended on its terminal; nothing when the nets would not stay as they were. */
  public static placed(sheet: Sheet, component: Component, tie: Tie): Edited | undefined {
    const { catalog, design } = sheet;
    const terminal = catalog.terminals(component).find((each) => each.port === tie.port);
    if (terminal === undefined) {
      return undefined;
    }
    const added = new Sheet({ ...design, components: [...design.components, component] }, catalog);
    if (!Resizing.keeps(sheet, added)) {
      return undefined;
    }
    const wired = added.wired(added.route(tie.from, terminal.at, false));
    const after = new Sheet(wired, catalog);
    const pair = [terminal.id, sheet.terminalAt(tie.from)?.id ?? terminal.id];
    const lone = sheet.terminalAt(tie.from) === undefined;
    if (Joining.refusal(sheet, after) !== undefined || (!lone && !Resizing.keeps(sheet, after, pair))) {
      return undefined;
    }
    return { design: wired, keys: [Keys.component(component)] };
  }
}
