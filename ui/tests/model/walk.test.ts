/** A long random walk over everything that can be done with a wire in hand, holding what is said to the drawing. */

import { describe, expect, it } from "vitest";

import { DesignReader } from "../../src/model/Design";
import type { Segment } from "../../src/model/Geometry";
import { Json } from "../../src/model/Json";
import { Keys } from "../../src/model/Keys";
import { PaletteView } from "../../src/model/PaletteView";
import { Reachable } from "../../src/model/Reachable";
import { Sheet } from "../../src/model/Sheet";
import { States } from "../../src/model/State";
import { Viewport } from "../../src/model/Viewport";
import { Hand, Made } from "./hand";
import { Dice, Drawing, Seeds } from "./support";

/** The steps of the grid that wires cover. */
class Cover {
  public static of(wires: readonly Segment[]): Set<string> {
    const units = new Set<string>();
    for (const [x1, y1, x2, y2] of wires) {
      const length = Math.abs(x2 - x1) + Math.abs(y2 - y1);
      for (let step = 0; step < length; step += 1) {
        const [x, y] = [Math.min(x1, x2), Math.min(y1, y2)];
        units.add(y1 === y2 ? `${String(x + step)},${String(y)},h` : `${String(x)},${String(y + step)},v`);
      }
    }
    return units;
  }

  /** Whether one of `units` ends at one of the loose ends of the drawing. */
  public static open(units: ReadonlySet<string>, hand: Hand): boolean {
    return Drawing.looseEnds(hand.sheet).some(
      ([x, y]) =>
        [`${String(x)},${String(y)},h`, `${String(x - 1)},${String(y)},h`].some((unit) => units.has(unit)) ||
        [`${String(x)},${String(y)},v`, `${String(x)},${String(y - 1)},v`].some((unit) => units.has(unit)),
    );
  }
}

/** One walker: a studio, its dice and what it has seen the wire in hand lay. */
class Walker {
  private static readonly PARTS = ["wire", "sink", "alien", "source", "out"];

  public readonly hand: Hand;
  private readonly dice: Dice;
  /** The pieces the wire in hand has laid. */
  private laid = new Set<string>();
  /** The drawing before the first of them, while nothing else was done since. */
  private origin: string | undefined;
  public readonly done: string[] = [];

  public constructor(seed: number) {
    this.dice = new Dice(seed);
    // Two older wires cross the middle of the sheet, for corners and turns to meet.
    const sheet = Made.laid(["source", 0, 0], ["sink", 40, 0], ["wire", 40, 16]);
    const crossing = sheet.wired([
      [3, 0, 37, 0],
      [14, -8, 14, 14],
    ]);
    this.hand = new Hand(new Sheet(crossing, sheet.catalog));
    const { studio } = this.hand;
    const { tabs } = studio.store.get();
    studio.store.set({ tabs: [...tabs, States.tab("q", Made.laid().design, new Viewport())] });
  }

  /** Whether a wire is in hand: drawn from somewhere, or held by a part tied to it. */
  private holding(): boolean {
    const { tool } = this.hand.studio.store.get();
    return (tool.kind === "wire" && tool.from !== undefined) || (tool.kind === "place" && tool.tie !== undefined);
  }

  private point(): [number, number] {
    return [this.dice.below(30) * 2 - 6, this.dice.below(20) * 2 - 10];
  }

  private terminal(): [number, number] {
    const terminals = this.hand.sheet.terminals();
    return [...(terminals[this.dice.below(terminals.length)]?.at ?? this.point())];
  }

  private take(): void {
    const { studio, sheet } = this.hand;
    const part = sheet.catalog.part(Walker.PARTS[this.dice.below(Walker.PARTS.length)] ?? "");
    const { tool } = studio.store.get();
    if (part === undefined) {
      return;
    }
    const from = tool.kind === "wire" ? tool.from : undefined;
    const wire = from === undefined ? undefined : new Reachable(sheet, from);
    studio.pointing.hold(PaletteView.taken(tool, part, wire));
  }

  private choose(keys: readonly string[]): void {
    const key = keys[this.dice.below(keys.length)];
    this.hand.studio.editing.select(key === undefined ? [] : [key]);
  }

  private actions(): Record<string, () => void> {
    const { hand } = this;
    const { studio } = hand;
    const press = (): void => {
      hand.press(this.point());
    };
    const key = (name: string, control = false): void => {
      studio.keyboard.press({ key: name, control, shift: false });
    };
    return {
      // Only without a wire in hand, so that one step never lets a wire go and takes up another.
      start: () => {
        if (!this.holding()) {
          key("w");
          hand.press(this.terminal());
        }
      },
      press,
      corner: press,
      laid: press,
      onTerminal: () => {
        hand.press(this.terminal());
      },
      escape: () => {
        key("Escape");
      },
      enter: () => {
        key("Enter");
      },
      tab: () => {
        key("Tab");
      },
      wire: () => {
        key("w");
      },
      ground: () => {
        key("g");
      },
      label: () => {
        key("l");
      },
      probe: () => {
        key("p");
      },
      turn: () => {
        key("r");
      },
      take: () => {
        this.take();
      },
      part: () => {
        this.take();
      },
      choose: () => {
        this.choose(hand.sheet.keys());
      },
      remove: () => {
        key("Delete");
      },
      discard: () => {
        studio.editing.discard();
      },
      copy: () => {
        key("c", true);
      },
      cut: () => {
        key("x", true);
      },
      paste: () => {
        key("v", true);
      },
      undo: () => {
        key("z", true);
      },
      redo: () => {
        key("y", true);
      },
      param: () => {
        const [first] = hand.sheet.design.components;
        studio.editing.param(first?.name ?? "", "made", String(this.dice.below(9)), false);
      },
      tabs: () => {
        studio.projects.activate("q");
        studio.projects.activate("p");
      },
    };
  }

  /** One step, with what must hold after it. */
  public step(): void {
    const actions = this.actions();
    const names = Object.keys(actions);
    // Half of the time without a wire one is started, so that most steps have one in hand.
    const restart = !this.holding() && this.dice.below(2) === 0;
    const name = restart ? "start" : (names[this.dice.below(names.length)] ?? "press");
    const { studio } = this.hand;
    const held = this.holding();
    const before = this.hand.sheet.design;
    const selected = studio.store.tab()?.selection ?? new Set<string>();
    const drawing = JSON.stringify(before);
    const nets = Drawing.nets(this.hand.sheet);
    studio.store.set({ notice: undefined });
    actions[name]?.();
    this.done.push(name);
    const after = this.hand.sheet.design;
    const notice = studio.store.get().notice ?? "";
    const trail = `after ${this.done.slice(-12).join(" ")}: ${notice}`;

    // No part disappears but by Undo, Redo, Delete or Cut.
    if (!["undo", "redo", "remove", "cut", "discard"].includes(name)) {
      const kept = after.components.map((each) => each.name);
      for (const component of before.components) {
        expect(kept, trail).toContain(component.name);
      }
    } else if (name === "remove" || name === "cut" || name === "discard") {
      const gone = before.components.filter((each) => !after.components.some((left) => left.name === each.name));
      expect(
        gone.filter((each) => !selected.has(Keys.component(each))),
        trail,
      ).toEqual([]);
    }

    const covered = Cover.of(after.wires);
    const was = Cover.of(before.wires);
    const ofWire = ["press", "corner", "laid", "onTerminal", "enter", "start"].includes(name);
    if (notice.includes("does not join")) {
      // Taken back is the drawing before the wire, byte for byte; else nothing of the drawing changed.
      const taken = notice.includes("taken back");
      const expected = taken ? this.origin : drawing;
      expect(JSON.stringify(after), trail).toBe(expected);
      const reference = new Sheet(
        DesignReader.read(new Json(JSON.parse(expected ?? drawing))),
        this.hand.sheet.catalog,
      );
      expect(Drawing.nets(this.hand.sheet), trail).toEqual(Drawing.nets(reference));
      expect(Drawing.nets(this.hand.sheet), trail).toEqual(taken ? Drawing.nets(reference) : nets);
      // With pieces laid and nothing else done since, it is taken back.
      expect(taken, trail).toBe(this.origin !== undefined && [...this.laid].some((unit) => was.has(unit)));
      if (taken) {
        this.laid.clear();
      }
    } else if (notice.includes("open at its end")) {
      expect(Drawing.looseEnds(this.hand.sheet).length, trail).toBeGreaterThan(0);
    }
    const changed = JSON.stringify(after) !== drawing;
    const part = after.components.length > before.components.length;
    if (changed && ofWire && !part && this.laid.size === 0) {
      this.origin = drawing;
    } else if (changed && (!ofWire || part)) {
      this.origin = undefined;
    }
    // A wire's own actions add to what it laid; anything else only takes from it.
    if (["press", "corner", "laid", "onTerminal", "enter"].includes(name) && (held || this.holding())) {
      for (const unit of covered) {
        if (!was.has(unit)) {
          this.laid.add(unit);
        }
      }
    }
    this.laid = new Set([...this.laid].filter((unit) => covered.has(unit)));
    if (!this.holding()) {
      if (Cover.open(this.laid, this.hand)) {
        expect(notice, trail).toContain("stays in the drawing");
      }
      this.laid.clear();
      this.origin = undefined;
    }
  }
}

describe("a random walk with a wire in hand", () => {
  // Many short walks: a drawing full of parts leaves a wire no way to go.
  it.each(Array.from({ length: Seeds.count(12, 60) }, (_, each) => each + 1))(
    "loses no part and leaves no piece in silence, seed %i",
    (seed) => {
      const walker = new Walker(seed * 7919);
      for (let step = 0; step < 120; step += 1) {
        walker.step();
      }
    },
  );
});
