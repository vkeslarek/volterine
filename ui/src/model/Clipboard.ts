/** A copied part of a sheet, and pasting it with new names. */

import { Joins } from "./Connectivity";
import type { Component, Design } from "./Design";
import { Geometry, type Point, type Segment } from "./Geometry";
import { Identity } from "./Identity";
import { Keys, type Selection } from "./Keys";
import { Names } from "./Names";
import { Numbering } from "./Numbering";
import { Sheet, type Edited } from "./Sheet";

/** What was copied, with the point the pointer holds it by. */
export class Fragment {
  /** The elements, as a design of their own. */
  public readonly design: Design;
  /** The point it is carried by. */
  public readonly anchor: Point;

  /** A fragment. */
  private constructor(design: Design, anchor: Point) {
    this.design = design;
    this.anchor = anchor;
  }

  /** The elements of `selection`; nothing when it is empty. */
  public static copy(sheet: Sheet, selection: Selection): Fragment | undefined {
    const design = sheet.design;
    const components = design.components.filter((component) => selection.has(Keys.component(component)));
    const names = new Set(components.map((component) => component.name));
    const copied: Design = {
      ...design,
      components,
      wires: Fragment.wires(sheet, selection, names),
      grounds: design.grounds.filter((ground) => selection.has(Keys.ground(ground))),
      labels: design.labels.filter((label) => selection.has(Keys.label(label))),
      probes: design.probes.filter((probe) =>
        probe.terminal === undefined ? selection.has(Keys.probe(probe)) : names.has(Sheet.owner(probe.terminal)),
      ),
    };
    const box = new Sheet(copied, sheet.catalog).bounds();
    if (box === undefined) {
      return undefined;
    }
    return new Fragment(copied, Geometry.snap((box[0] + box[2]) / 2, (box[1] + box[3]) / 2));
  }

  /** The wires to copy: those selected, and those that join copied parts to one another and to no other. */
  private static wires(sheet: Sheet, selection: Selection, names: ReadonlySet<string>): Segment[] {
    const { wires } = sheet.design;
    const groups = new Joins();
    for (const wire of wires) {
      const [start, end] = Geometry.ends(wire);
      groups.join(Geometry.key(start), Geometry.key(end));
    }
    const pins = sheet.terminals().map((terminal) => ({
      group: groups.root(Geometry.key(terminal.at)),
      copied: names.has(Sheet.owner(terminal.id)),
    }));
    const inside = (group: string): boolean => {
      const held = pins.filter((pin) => pin.group === group);
      return held.length > 1 && held.every((pin) => pin.copied);
    };
    return wires.filter(
      (wire) => selection.has(Keys.wire(wire)) || inside(groups.root(Geometry.key([wire[0], wire[1]]))),
    );
  }

  /** The fragment as it lies when its anchor is at `at`. */
  public placedAt(at: Point): Design {
    const by = Geometry.between(this.anchor, at);
    const moved = (point: Point): Point => Geometry.add(point, by);
    return {
      ...this.design,
      components: this.design.components.map((component) => ({ ...component, at: moved(component.at) })),
      wires: this.design.wires.map((wire): Segment => {
        const [start, end] = Geometry.ends(wire);
        return Geometry.segment(moved(start), moved(end));
      }),
      grounds: this.design.grounds.map(moved),
      labels: this.design.labels.map((label) => ({ ...label, at: moved(label.at) })),
      probes: this.design.probes.map((probe) => (probe.at === undefined ? probe : { ...probe, at: moved(probe.at) })),
    };
  }

  /** `sheet` with the fragment at `at`, parts and probes under new names. */
  public paste(sheet: Sheet, at: Point): Edited {
    const placed = this.placedAt(at);
    const taken = sheet.componentNames();
    const renamed = new Map<string, string>();
    const present = [...sheet.design.components];
    const components = placed.components.map((component): Component => {
      const part = sheet.catalog.part(component.part);
      const name = Names.next(part?.letter ?? "X", taken);
      taken.push(name);
      renamed.set(component.name, name);
      const params =
        part === undefined ? component.params : Numbering.numbered(part, component.params, present, sheet.catalog);
      const pasted = { ...component, id: Identity.fresh(), name, params };
      present.push(pasted);
      return pasted;
    });
    const probeNames = sheet.design.probes.map((probe) => probe.name);
    const probes = placed.probes.map((probe) => {
      const name = probeNames.includes(probe.name) ? Names.next("probe", probeNames) : probe.name;
      probeNames.push(name);
      const id = Identity.fresh();
      if (probe.terminal === undefined) {
        return { ...probe, id, name };
      }
      const [owner = "", port = ""] = probe.terminal.split(".");
      return { ...probe, id, name, terminal: `${renamed.get(owner) ?? owner}.${port}` };
    });
    const design = sheet.design;
    const merged: Design = {
      ...design,
      components: [...design.components, ...components],
      wires: [...design.wires, ...placed.wires],
      grounds: [...design.grounds, ...placed.grounds],
      labels: [...design.labels, ...placed.labels],
      probes: [...design.probes, ...probes],
    };
    const keys = [
      ...components.map((component) => Keys.component(component)),
      ...placed.wires.map((wire) => Keys.wire(wire)),
      ...placed.grounds.map((ground) => Keys.ground(ground)),
      ...placed.labels.map((label) => Keys.label(label)),
      ...probes.map((probe) => Keys.probe(probe)),
    ];
    return { design: sheet.normal(merged), keys };
  }
}
