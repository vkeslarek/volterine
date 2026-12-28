/** A design with its catalog: what lies where, and the edits that add to it. Every edit returns a new design. */

import { type Catalog, type Part, type Terminal } from "./Catalog";
import type { Component, Design, Label, Probe } from "./Design";
import { Geometry, type Box, type Orientation, type Point, type Segment } from "./Geometry";
import { Keys, type Selection } from "./Keys";
import { Names } from "./Names";
import { WireSet } from "./Wires";

/** A design after an edit, with what to select. */
export interface Edited {
  readonly design: Design;
  readonly keys: readonly string[];
}

/** A sheet. */
export class Sheet {
  /** The drawing. */
  public readonly design: Design;
  /** The parts. */
  public readonly catalog: Catalog;

  /** The sheet of `design`. */
  public constructor(design: Design, catalog: Catalog) {
    this.design = design;
    this.catalog = catalog;
  }

  /** Every terminal of every component. */
  public terminals(): Terminal[] {
    return this.design.components.flatMap((component) => this.catalog.terminals(component));
  }

  /** `design` with its wires in normal form. */
  public normal(design: Design): Design {
    const terminals = new Sheet(design, this.catalog).terminals().map((terminal) => terminal.at);
    const marks = [...terminals, ...design.labels.map((label) => label.at)];
    return { ...design, wires: WireSet.normal(design.wires, marks) };
  }

  /** The names of the components. */
  public componentNames(): string[] {
    return this.design.components.map((component) => component.name);
  }

  /** A component of `part` at `at`, named with the lowest free number and with the part's starting values. */
  public newComponent(part: Part, at: Point, orientation: Orientation): Component {
    const model = part.models[0] ?? "";
    const waveform = this.catalog.startingWaveform(part);
    return {
      name: Names.next(part.letter, this.componentNames()),
      part: part.id,
      model,
      at,
      turn: orientation.turn,
      mirror: orientation.mirror,
      params: this.catalog.startingParams(part, model),
      ...(waveform === undefined ? {} : { waveform }),
    };
  }

  /**
   * Places a component. A two-terminal part laid on a straight wire that both terminals touch takes the place of the piece
   * of wire between them.
   */
  public place(part: Part, at: Point, orientation: Orientation): Edited {
    const component = this.newComponent(part, at, orientation);
    const design = this.normal({ ...this.design, components: [...this.design.components, component] });
    const ends = this.catalog.terminals(component).map((terminal) => terminal.at);
    const [first, second] = ends;
    const bridged = ends.length === 2 && first !== undefined && second !== undefined;
    const covered = bridged && this.design.wires.some((wire) => Sheet.covers(wire, first, second));
    const between = bridged ? Geometry.segment(first, second) : undefined;
    const wires = covered ? design.wires.filter((wire) => wire.join() !== between?.join()) : design.wires;
    return { design: { ...design, wires }, keys: [Keys.component(component)] };
  }

  /** Whether both points lie on `wire`. */
  private static covers(wire: Segment, first: Point, second: Point): boolean {
    return Geometry.liesOn(wire, first) && Geometry.liesOn(wire, second);
  }

  /** Adds wires. */
  public wired(wires: readonly Segment[]): Design {
    return this.normal({ ...this.design, wires: [...this.design.wires, ...wires] });
  }

  /** Adds a ground, once at a point. */
  public grounded(at: Point): Edited {
    const present = this.design.grounds.some((ground) => Geometry.same(ground, at));
    const grounds = present ? this.design.grounds : [...this.design.grounds, at];
    return { design: { ...this.design, grounds }, keys: [Keys.ground(at)] };
  }

  /** Adds a label named `name` at `at`, replacing one there. */
  public labelled(at: Point, name: string): Edited {
    const label: Label = { name, at };
    const labels = [...this.design.labels.filter((other) => !Geometry.same(other.at, at)), label];
    return { design: this.normal({ ...this.design, labels }), keys: [Keys.label(label)] };
  }

  /** The name a new label gets. */
  public nextLabel(): string {
    return Names.next(
      "net",
      this.design.labels.map((label) => label.name),
    );
  }

  /** A probe at `at`: of the current into the part on a terminal, of the voltage on a wire; nothing on empty sheet. */
  public probed(at: Point): Edited | undefined {
    const terminal = this.terminals().find((candidate) => Geometry.same(candidate.at, at));
    const onWire = this.design.wires.some((wire) => Geometry.liesOn(wire, at));
    const onGround = this.design.grounds.some((ground) => Geometry.same(ground, at));
    const name = Names.next(
      "probe",
      this.design.probes.map((probe) => probe.name),
    );
    let probe: Probe | undefined;
    if (terminal !== undefined) {
      probe = { name, measures: "current", terminal: terminal.id };
    } else if (onWire || onGround) {
      probe = { name, measures: "voltage", at };
    }
    if (probe === undefined) {
      return undefined;
    }
    return { design: { ...this.design, probes: [...this.design.probes, probe] }, keys: [Keys.probe(probe)] };
  }

  /** Where a probe is shown: its point, or its terminal's. */
  public probeAt(probe: Probe): Point | undefined {
    return probe.at ?? this.terminals().find((terminal) => terminal.id === probe.terminal)?.at;
  }

  /** The design without the elements of `selection`; probes of removed terminals go with them. */
  public removed(selection: Selection): Design {
    const components = this.design.components.filter((component) => !selection.has(Keys.component(component)));
    const names = new Set(components.map((component) => component.name));
    const probes = this.design.probes.filter(
      (probe) =>
        !selection.has(Keys.probe(probe)) && (probe.terminal === undefined || names.has(Sheet.owner(probe.terminal))),
    );
    return this.normal({
      ...this.design,
      components,
      probes,
      wires: this.design.wires.filter((wire) => !selection.has(Keys.wire(wire))),
      grounds: this.design.grounds.filter((ground) => !selection.has(Keys.ground(ground))),
      labels: this.design.labels.filter((label) => !selection.has(Keys.label(label))),
    });
  }

  /** The component of a terminal id `component.port`. */
  public static owner(terminal: string): string {
    return terminal.split(".")[0] ?? "";
  }

  /** Every key on the sheet. */
  public keys(): string[] {
    return [
      ...this.design.components.map((component) => Keys.component(component)),
      ...this.design.wires.map((wire) => Keys.wire(wire)),
      ...this.design.grounds.map((ground) => Keys.ground(ground)),
      ...this.design.labels.map((label) => Keys.label(label)),
      ...this.design.probes.map((probe) => Keys.probe(probe)),
    ];
  }

  /** The smallest rectangle around the whole drawing. */
  public bounds(): Box | undefined {
    const points: Point[] = [
      ...this.design.wires.flatMap((wire) => Geometry.ends(wire)),
      ...this.design.grounds,
      ...this.design.labels.map((label) => label.at),
    ];
    return Geometry.union([
      ...this.design.components.map((component) => this.catalog.bounds(component)),
      ...points.map((point) => Geometry.box(point, point)),
    ]);
  }

  /** The terminal or wire end within half a grid step of a point of the plane. */
  public connectorAt(point: Point): Point | undefined {
    const candidates = [
      ...this.terminals().map((terminal) => terminal.at),
      ...this.design.wires.flatMap((wire) => Geometry.ends(wire)),
      ...this.marks(),
    ];
    return candidates.find((candidate) => Math.hypot(candidate[0] - point[0], candidate[1] - point[1]) <= 0.5);
  }

  /** The points of the grounds and labels. */
  private marks(): Point[] {
    return [...this.design.grounds, ...this.design.labels.map((label) => label.at)];
  }

  /** Whether a wire that reaches `at` ends there: a terminal, a wire, a ground or a label is at the point. */
  public isJoint(at: Point): boolean {
    return (
      this.terminals().some((terminal) => Geometry.same(terminal.at, at)) ||
      this.marks().some((mark) => Geometry.same(mark, at)) ||
      this.design.wires.some((wire) => Geometry.liesOn(wire, at))
    );
  }

  /** The element under a point of the plane: probes first, then labels, grounds, wires and components. */
  public elementAt(point: Point): string | undefined {
    const near = (at: Point, within: number): boolean => Math.hypot(at[0] - point[0], at[1] - point[1]) <= within;
    const probe = this.design.probes.find((candidate) => {
      const at = this.probeAt(candidate);
      return at !== undefined && near([at[0] + 1, at[1] - 1.2], 0.9);
    });
    if (probe !== undefined) {
      return Keys.probe(probe);
    }
    const label = this.design.labels.find((candidate) => near([candidate.at[0], candidate.at[1] - 0.8], 1));
    if (label !== undefined) {
      return Keys.label(label);
    }
    const ground = this.design.grounds.find((candidate) => near([candidate[0], candidate[1] + 0.9], 0.9));
    if (ground !== undefined) {
      return Keys.ground(ground);
    }
    const wire = this.design.wires.find((candidate) => Geometry.distance(candidate, point) <= 0.4);
    const component = this.design.components.find((candidate) =>
      Geometry.holds(this.catalog.bounds(candidate), point, 0.1),
    );
    if (wire !== undefined && (component === undefined || Geometry.distance(wire, point) <= 0.2)) {
      return Keys.wire(wire);
    }
    return component === undefined ? undefined : Keys.component(component);
  }

  /** The elements that `box` encloses whole. */
  public enclosed(box: Box): string[] {
    const inside = (point: Point): boolean => Geometry.holds(box, point);
    return [
      ...this.design.components
        .filter((component) => Geometry.encloses(box, this.catalog.bounds(component)))
        .map((component) => Keys.component(component)),
      ...this.design.wires.filter((wire) => Geometry.ends(wire).every(inside)).map((wire) => Keys.wire(wire)),
      ...this.design.grounds.filter(inside).map((ground) => Keys.ground(ground)),
      ...this.design.labels.filter((label) => inside(label.at)).map((label) => Keys.label(label)),
      ...this.design.probes
        .filter((probe) => {
          const at = this.probeAt(probe);
          return at !== undefined && inside(at);
        })
        .map((probe) => Keys.probe(probe)),
    ];
  }
}
