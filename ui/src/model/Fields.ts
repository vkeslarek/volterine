/** The edits the Properties panel makes: names, params, waveform, model and what a probe reads. */

import { Connectivity } from "./Connectivity";
import type { Component, Design, Label, Params, Probe } from "./Design";
import { Geometry, type Point, type Segment } from "./Geometry";
import { Keys } from "./Keys";
import { Names } from "./Names";
import { Sheet, type Edited } from "./Sheet";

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

  /** Renames a component, its current probes following; nothing when the name is illegal or taken. */
  public static renamedComponent(sheet: Sheet, component: Component, name: string): Edited | undefined {
    if (!Names.isLegal(name) || sheet.componentNames().includes(name)) {
      return undefined;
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

  /** Renames a probe; nothing when the name is illegal or taken. */
  public static renamedProbe(sheet: Sheet, probe: Probe, name: string): Edited | undefined {
    const taken = sheet.design.probes.some((other) => other !== probe && other.name === name);
    if (!Names.isLegal(name) || taken) {
      return undefined;
    }
    const renamed = { ...probe, name };
    const probes = sheet.design.probes.map((other) => (other === probe ? renamed : other));
    return { design: { ...sheet.design, probes }, keys: [Keys.probe(renamed)] };
  }

  /** Renames a label; nothing when the name is illegal. */
  public static renamedLabel(sheet: Sheet, label: Label, name: string): Edited | undefined {
    if (!Names.isLegal(name)) {
      return undefined;
    }
    const renamed = { ...label, name };
    const labels = sheet.design.labels.map((other) => (other === label ? renamed : other));
    return { design: { ...sheet.design, labels }, keys: [Keys.label(renamed)] };
  }

  /** Names the net of `wire`: its labels take the name, or it gets one; an empty name takes its labels away. */
  public static namedNet(sheet: Sheet, wire: Segment, name: string): Edited | undefined {
    if (name !== "" && !Names.isLegal(name)) {
      return undefined;
    }
    const nets = new Connectivity(sheet);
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

  /** A current probe read as the voltage at its terminal, or the other way round. */
  public static remeasured(sheet: Sheet, probe: Probe): Edited | undefined {
    const at = sheet.probeAt(probe);
    if (at === undefined) {
      return undefined;
    }
    let changed: Probe;
    if (probe.measures === "current") {
      changed = { name: probe.name, measures: "voltage", at };
    } else {
      const terminal = sheet.terminals().find((candidate) => Geometry.same(candidate.at, at));
      if (terminal === undefined) {
        return undefined;
      }
      changed = { name: probe.name, measures: "current", terminal: terminal.id };
    }
    const probes = sheet.design.probes.map((other) => (other === probe ? changed : other));
    return { design: { ...sheet.design, probes }, keys: [Keys.probe(changed)] };
  }

  /** A component with the waveform `model`, or none when it is empty. */
  public static withWaveform(sheet: Sheet, component: Component, model: string): Component {
    const without: Component = {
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
