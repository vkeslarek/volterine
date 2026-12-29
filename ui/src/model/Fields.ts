/** The edits the Properties panel makes: names, params, waveform, model and what a probe reads. */

import { Connectivity } from "./Connectivity";
import type { Component, Design, Label, Params, Probe } from "./Design";
import { Geometry, type Point, type Segment } from "./Geometry";
import { Keys } from "./Keys";
import { Names } from "./Names";
import { Sheet, type Edited } from "./Sheet";

/** An edit of a name, or why it is refused. */
export type Naming = Edited | { readonly fault: string };

/** The edits of one element's fields. */
export class Fields {
  /** `params` with `name` set to `value`, or without it when the value is empty. */
  public static withParam(params: Params, name: string, value: string): Params {
    const others = Object.entries(params).filter(([key]) => key !== name);
    return Object.fromEntries(value.trim() === "" ? others : [...others, [name, value.trim()]]);
  }

  /** `design` with `changed` in place of the component it names. */
  public static replaced(design: Design, changed: Component): Design {
    const components = design.components.map((component) => (component.name === changed.name ? changed : component));
    return { ...design, components };
  }

  /** Why `name` cannot name an element, when it cannot: it is no name, one of `kept`, or one of `taken` has it. */
  private static refusal(
    name: string,
    taken: readonly string[],
    kept: readonly string[],
  ): { fault: string } | undefined {
    if (!Names.isLegal(name)) {
      return { fault: `"${name}" is not a name: letters, digits and _, not first a digit.` };
    }
    if (kept.includes(name)) {
      return { fault: `${name} is a name the simulator keeps for itself: choose another, such as ${name}1.` };
    }
    return taken.includes(name) ? { fault: `${name} is taken.` } : undefined;
  }

  /** The names no net may have. */
  private static keptFromNets(sheet: Sheet): string[] {
    const { words, everywhere } = sheet.catalog.data.keptNames;
    return [...words, ...everywhere];
  }

  /** Renames a component, its current probes following. */
  public static renamedComponent(sheet: Sheet, component: Component, name: string): Naming {
    const { words, everywhere, parts } = sheet.catalog.data.keptNames;
    const refused = Fields.refusal(name, sheet.componentNames(), [...words, ...everywhere, ...parts]);
    if (refused !== undefined) {
      return refused;
    }
    const design = sheet.design;
    const renamed = { ...component, name };
    const probes = design.probes.map((probe) => {
      if (probe.terminal === undefined || Sheet.owner(probe.terminal) !== component.name) {
        return probe;
      }
      return { ...probe, terminal: `${name}.${probe.terminal.split(".")[1] ?? ""}` };
    });
    const components = design.components.map((other) => (other === component ? renamed : other));
    return { design: { ...design, components, probes }, keys: [Keys.component(renamed)] };
  }

  /** Renames a probe. */
  public static renamedProbe(sheet: Sheet, probe: Probe, name: string): Naming {
    const taken = sheet.design.probes.filter((other) => other !== probe).map((other) => other.name);
    const refused = Fields.refusal(name, taken, sheet.catalog.data.keptNames.words);
    if (refused !== undefined) {
      return refused;
    }
    const renamed = { ...probe, name };
    const probes = sheet.design.probes.map((other) => (other === probe ? renamed : other));
    return { design: { ...sheet.design, probes }, keys: [Keys.probe(renamed)] };
  }

  /** Renames a label. */
  public static renamedLabel(sheet: Sheet, label: Label, name: string): Naming {
    const refused = Fields.refusal(name, [], Fields.keptFromNets(sheet));
    if (refused !== undefined) {
      return refused;
    }
    const renamed = { ...label, name };
    const labels = sheet.design.labels.map((other) => (other === label ? renamed : other));
    return { design: { ...sheet.design, labels }, keys: [Keys.label(renamed)] };
  }

  /** Names the net of `wire`: its labels take the name, or it gets one; an empty name takes its labels away. */
  public static namedNet(sheet: Sheet, wire: Segment, name: string): Naming {
    const refused = name === "" ? undefined : Fields.refusal(name, [], Fields.keptFromNets(sheet));
    if (refused !== undefined) {
      return refused;
    }
    const nets = Connectivity.of(sheet);
    const net = nets.netOfWire(wire);
    const { design } = sheet;
    const named = design.labels.filter((label) => nets.netAt(label.at) === net);
    let labels: readonly Label[];
    if (name === "") {
      labels = design.labels.filter((label) => !named.includes(label));
    } else if (named.length > 0) {
      labels = design.labels.map((label) => (named.includes(label) ? { ...label, name } : label));
    } else {
      const middle = Geometry.snap((wire[0] + wire[2]) / 2, (wire[1] + wire[3]) / 2);
      labels = [...design.labels, { name, at: middle }];
    }
    const normal = sheet.normal({ ...design, labels });
    const start: Point = [wire[0], wire[1]];
    const kept = normal.wires.find((each) => Geometry.liesOn(each, start) && Geometry.liesOn(wire, [each[0], each[1]]));
    return { design: normal, keys: kept === undefined ? [] : [Keys.wire(kept)] };
  }

  /** A current probe moved to the terminal `terminal`. */
  public static reattached(sheet: Sheet, name: string, terminal: string): Edited | undefined {
    const probe = sheet.design.probes.find((each) => each.name === name);
    if (probe === undefined) {
      return undefined;
    }
    const changed: Probe = { ...probe, terminal };
    const probes = sheet.design.probes.map((other) => (other === probe ? changed : other));
    return { design: { ...sheet.design, probes }, keys: [Keys.probe(changed)] };
  }

  /** A current probe read as the voltage at its terminal, or the other way round. */
  public static remeasured(sheet: Sheet, probe: Probe): Edited | undefined {
    const at = sheet.probeAt(probe);
    if (at === undefined) {
      return undefined;
    }
    let changed: Probe;
    if (probe.measures === "current") {
      changed = { id: probe.id, name: probe.name, measures: "voltage", at };
    } else {
      const terminal = sheet.terminals().find((candidate) => Geometry.same(candidate.at, at));
      if (terminal === undefined) {
        return undefined;
      }
      changed = { id: probe.id, name: probe.name, measures: "current", terminal: terminal.id };
    }
    const probes = sheet.design.probes.map((other) => (other === probe ? changed : other));
    return { design: { ...sheet.design, probes }, keys: [Keys.probe(changed)] };
  }

  /** A component with the waveform `model`, or none when it is empty. */
  public static withWaveform(sheet: Sheet, component: Component, model: string): Component {
    const without: Component = {
      id: component.id,
      name: component.name,
      part: component.part,
      model: component.model,
      at: component.at,
      turn: component.turn,
      mirror: component.mirror,
      params: component.params,
    };
    if (model === "") {
      return without;
    }
    const params = sheet.catalog.data.waveforms.starts[model] ?? {};
    return { ...without, waveform: { model, params } };
  }
}
