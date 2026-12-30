/** The drawing as curves read it: what each choice is called now, and which signal of a result shows it. */

import type { Catalog } from "./Catalog";
import { Connectivity } from "./Connectivity";
import { NetTypes } from "./NetTypes";
import type { Wired } from "./NetValue";
import { Curves, type CurveName, type Subject } from "./Curve";
import type { Design, Probe } from "./Design";
import type { Signal } from "./ResultAnswers";
import { Sheet } from "./Sheet";

/** A net of the drawing that a choice names. */
interface Found {
  readonly net: string;
  /** Its terminals, those of the choice first. */
  readonly terminals: readonly string[];
}

/** The choices of one drawing. */
export class Subjects {
  /** The drawing; absent before there is one. */
  private readonly sheet: Sheet | undefined;
  /** `name.port` of each terminal by `identity.port`, and the other way round. */
  private readonly names = new Map<string, string>();
  private readonly lasting = new Map<string, string>();

  /** The choices over `sheet`. */
  public constructor(sheet: Sheet | undefined) {
    this.sheet = sheet;
    const identities = new Map(sheet?.design.components.map((component) => [component.name, component.id]));
    for (const { id } of sheet?.terminals() ?? []) {
      const [owner = "", port = ""] = id.split(".");
      const lasting = `${identities.get(owner) ?? owner}.${port}`;
      this.names.set(lasting, id);
      this.lasting.set(id, lasting);
    }
  }

  /** The choices over the drawing `design`. */
  public static of(design: Design | undefined, catalog: Catalog | undefined): Subjects {
    return new Subjects(design === undefined || catalog === undefined ? undefined : new Sheet(design, catalog));
  }

  /** The choice of a probe. */
  public static probe(probe: Probe): CurveName {
    return { subject: { kind: "probe", id: probe.id }, called: probe.name };
  }

  /**
   * The choice of a probe that is not on the drawing, as that of the probe that now has its name. A file that gave two
   * probes one identity has them told apart anew at its reading, and their name is then all that links a curve to them.
   */
  public followed(curve: CurveName): CurveName {
    const { subject, called } = curve;
    if (subject.kind !== "probe" || this.probeOf(subject.id) !== undefined) {
      return curve;
    }
    const probe = this.sheet?.design.probes.find((each) => each.name === called);
    return probe === undefined ? curve : Subjects.probe(probe);
  }

  /** The choice of the net `net` of the drawing; none for ground, which is always nought. */
  public net(net: string): CurveName | undefined {
    if (this.sheet === undefined || Connectivity.of(this.sheet).isGround(net)) {
      return undefined;
    }
    const terminals = Connectivity.of(this.sheet)
      .terminalsOf(net)
      .map((id) => this.lasting.get(id) ?? id);
    const label = this.labelOf(net);
    const called = this.netName({ net, terminals });
    return called === undefined ? undefined : { subject: { kind: "net", terminals, label }, called };
  }

  /** The choice of the terminal `terminal`, told by the identity of its part. */
  public terminal(terminal: string): CurveName {
    const subject = { kind: "terminal", terminal } as const;
    return { subject, called: this.name({ subject, called: terminal }) };
  }

  /**
   * The wire whose value `signal` reads, to write it by its type; none for a signal that reads no net of the drawing,
   * as a current or a quantity, or one in another unit.
   */
  public wire(signal: Signal): Wired | undefined {
    if (this.sheet === undefined) {
      return undefined;
    }
    const nets = Connectivity.of(this.sheet);
    const probed = signal.probe === undefined ? undefined : this.probed(this.probeOf(signal.probe));
    const terminal = signal.terminals.map((id) => this.names.get(id)).find((id) => id !== undefined);
    const net = probed?.net ?? (terminal === undefined ? undefined : nets.netOfTerminal(terminal));
    if (net === undefined) {
      return undefined;
    }
    const types = NetTypes.of(this.sheet);
    const type = types.typeOf(net);
    return type?.probe.unit === signal.unit ? { type, width: types.widthOf(net) } : undefined;
  }

  /** `identity.port` of the terminal that the drawing calls `id`. */
  public identified(id: string): string {
    return this.lasting.get(id) ?? id;
  }

  /** What the choice is called now; what it was called when it is no longer on the drawing. */
  public name({ subject, called }: CurveName): string {
    if (subject.kind === "probe") {
      return this.probeOf(subject.id)?.name ?? called;
    }
    if (subject.kind === "quantity") {
      return subject.name;
    }
    if (subject.kind === "expression") {
      return subject.text;
    }
    if (subject.kind === "terminal") {
      const shown = this.names.get(subject.terminal);
      const probe = this.sheet?.design.probes.find((each) => each.measures === "current" && each.terminal === shown);
      return shown === undefined ? called : (probe?.name ?? `i(${shown})`);
    }
    const found = this.found(subject);
    return found === undefined ? called : (this.netName(found) ?? called);
  }

  /** Whether the choice is still on the drawing. */
  public has({ subject }: CurveName): boolean {
    if (subject.kind === "probe") {
      return this.probeOf(subject.id) !== undefined;
    }
    if (subject.kind === "quantity" || subject.kind === "expression") {
      return true;
    }
    return subject.kind === "terminal" ? this.names.has(subject.terminal) : this.found(subject) !== undefined;
  }

  /** The quantity the choice reads on the drawing now: two choices of one quantity give one curve on top of another. */
  public quantity({ subject }: CurveName): string | undefined {
    if (subject.kind === "quantity" || subject.kind === "expression") {
      return undefined;
    }
    if (subject.kind === "terminal") {
      return this.names.has(subject.terminal) ? `current ${subject.terminal}` : undefined;
    }
    if (subject.kind === "net") {
      const found = this.found(subject);
      return found === undefined ? undefined : `voltage ${found.net}`;
    }
    const probe = this.probeOf(subject.id);
    if (probe?.measures === "current") {
      return probe.terminal === undefined ? undefined : `current ${this.identified(probe.terminal)}`;
    }
    const net = this.probed(probe);
    return net === undefined ? undefined : `voltage ${net.net}`;
  }

  /** The signal of `signals` that shows the choice as the drawing is now; none when the result lacks it. */
  public signal({ subject }: CurveName, signals: readonly Signal[]): Signal | undefined {
    if (subject.kind === "quantity" || subject.kind === "expression") {
      const name = subject.kind === "quantity" ? subject.name : subject.text;
      return signals.find((signal) => signal.kind === "quantity" && signal.name === name);
    }
    if (subject.kind === "terminal") {
      return this.names.has(subject.terminal) ? Subjects.current(subject.terminal, signals) : undefined;
    }
    if (subject.kind === "net") {
      const found = this.found(subject);
      return found === undefined ? undefined : Subjects.voltage(found.terminals, signals, undefined);
    }
    const probe = this.probeOf(subject.id);
    if (probe?.measures === "current") {
      const terminal = probe.terminal === undefined ? undefined : this.identified(probe.terminal);
      return terminal === undefined ? undefined : Subjects.current(terminal, signals, probe.id);
    }
    const net = this.probed(probe);
    return net === undefined ? undefined : Subjects.voltage(net.terminals, signals, probe?.id);
  }

  /** How an expression names the choice, with the names the drawing has now. */
  public written(curve: CurveName): string {
    const { subject } = curve;
    const name = this.name(curve);
    if (subject.kind === "net") {
      const found = this.found(subject);
      return found === undefined ? Subjects.quoted(name) : `v(${Subjects.quoted(this.netName(found) ?? name)})`;
    }
    if (subject.kind === "terminal") {
      return `i(${Subjects.quoted(this.names.get(subject.terminal) ?? subject.terminal)})`;
    }
    return subject.kind === "expression" ? `(${name})` : Subjects.quoted(name);
  }

  /** `name` as a text writes it: between quotes when it is not a plain word, which the reader takes anywhere. */
  private static quoted(name: string): string {
    const plain = /^[\p{L}_][\p{L}\p{N}_.]*$/u.test(name) || /^[iv]\([\p{L}\p{N}_.]+\)$/u.test(name);
    return plain ? name : `"${name}"`;
  }

  /** What a recorded signal that no probe reads any more is called: by its net or its terminal as they are now. */
  public recorded(signal: Signal): string {
    const unread = { ...signal, probe: undefined };
    return this.name({ ...Curves.of(unread), called: signal.name });
  }

  /** The probe of identity `id`. */
  private probeOf(id: string): Probe | undefined {
    return this.sheet?.design.probes.find((probe) => probe.id === id);
  }

  /** The net a voltage probe reads. */
  private probed(probe: Probe | undefined): Found | undefined {
    if (this.sheet === undefined || probe?.at === undefined) {
      return undefined;
    }
    const nets = Connectivity.of(this.sheet);
    const net = nets.netAt(probe.at);
    return { net, terminals: nets.terminalsOf(net).map((id) => this.identified(id)) };
  }

  /**
   * The net a choice of one names now: that of its label when it still holds one of its terminals, else that of its
   * first terminal that is left, else that of its label.
   */
  private found(subject: Extract<Subject, { kind: "net" }>): Found | undefined {
    if (this.sheet === undefined) {
      return undefined;
    }
    const nets = Connectivity.of(this.sheet);
    const kept = subject.terminals.flatMap((each) => {
      const shown = this.names.get(each);
      const net = shown === undefined ? undefined : nets.netOfTerminal(shown);
      return net === undefined ? [] : [net];
    });
    const label = this.sheet.design.labels.find((each) => each.name === subject.label);
    const named = label === undefined ? undefined : nets.netAt(label.at);
    const net = named !== undefined && kept.includes(named) ? named : (kept[0] ?? named);
    if (net === undefined) {
      return undefined;
    }
    const there = nets.terminalsOf(net).map((id) => this.identified(id));
    const first = subject.terminals.filter((each) => there.includes(each));
    return { net, terminals: [...first, ...there.filter((each) => !first.includes(each))] };
  }

  /** The label of a net. */
  private labelOf(net: string): string | undefined {
    const { sheet } = this;
    return sheet?.design.labels.find((each) => Connectivity.of(sheet).netAt(each.at) === net)?.name;
  }

  /** The terminal of what drives the net of `terminals`, of those the drawing has. */
  private driver(terminals: readonly string[]): string | undefined {
    const { sheet } = this;
    if (sheet === undefined) {
      return undefined;
    }
    const found = sheet.design.components.flatMap((component) =>
      sheet.catalog.terminals(component).filter((each) => sheet.catalog.gives(component, each)),
    );
    return terminals.find((id) => found.some((each) => each.id === (this.names.get(id) ?? id)));
  }

  /** What a net is called: its label, else the terminal that drives it, else its first one; `gnd` for ground. */
  private netName({ net, terminals }: Found): string | undefined {
    if (this.sheet !== undefined && Connectivity.of(this.sheet).isGround(net)) {
      return "gnd";
    }
    const first = this.driver(terminals) ?? terminals[0];
    return this.labelOf(net) ?? (first === undefined ? undefined : (this.names.get(first) ?? first));
  }

  /** The current recorded at a terminal, that of the probe `probe` first. */
  private static current(terminal: string, signals: readonly Signal[], probe?: string): Signal | undefined {
    const there = signals.filter((signal) => signal.kind === "current" && signal.terminals[0] === terminal);
    return there.find((signal) => signal.probe === probe) ?? there[0];
  }

  /** The voltage recorded of the net of `terminals`: the probe's own, else the net's, by the first terminal found. */
  private static voltage(
    terminals: readonly string[],
    signals: readonly Signal[],
    probe: string | undefined,
  ): Signal | undefined {
    const voltages = signals.filter((signal) => signal.kind !== "current");
    for (const terminal of terminals) {
      const there = voltages.filter((signal) => signal.terminals.includes(terminal));
      const own = probe === undefined ? undefined : there.find((signal) => signal.probe === probe);
      const found = own ?? there.find((signal) => signal.kind === "net") ?? there[0];
      if (found !== undefined) {
        return found;
      }
    }
    return undefined;
  }
}
