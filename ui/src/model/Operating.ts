/**
 * The operating point on the drawing as it is now. A voltage belongs to a net that is recognised by the identities of its
 * terminals, a current to a part by its identity; what cannot be told apart for certain has no value.
 */

import { Connectivity } from "./Connectivity";
import type { Component } from "./Design";
import type { OperatingData, ResultSummary } from "./ResultAnswers";
import type { Sheet } from "./Sheet";
import { Subjects } from "./Subjects";

/** The operating point's result and its parts, as a project's results area holds them. */
export interface OperatingResult {
  readonly summary: ResultSummary | undefined;
  readonly data: OperatingData | undefined;
  /** The last transient or DC sweep that is done, whose end the meters show. */
  readonly ended?: ResultSummary | undefined;
  /** The live run, while its tab is in front: the sheet then shows the values at its last row. */
  readonly moment?: ResultSummary | undefined;
}

/** The values of one operating point on one drawing. */
export class Operating {
  /** The voltage of each net that has one, ground aside, by the net's name in the drawing. */
  public readonly voltages: ReadonlyMap<string, number>;
  /** The current into the first terminal of each part of two terminals that has one, by identity. */
  public readonly currents: ReadonlyMap<string, number>;
  /** Whether the drawing or its settings changed since the values were worked out. */
  public readonly stale: boolean;
  /** Why there is no value, or why they are greyed. */
  public readonly note: string | undefined;
  /** The drawing. */
  private readonly sheet: Sheet;

  /** What `result` says of `sheet`. */
  public constructor(sheet: Sheet, result: OperatingResult) {
    this.sheet = sheet;
    const { summary, data } = result;
    const current = Operating.current(result);
    this.stale = current !== undefined && summary?.stale === true;
    this.note = Operating.said(result);
    this.voltages = current === undefined ? new Map() : this.netValues(summary, current.grounded);
    this.currents = current === undefined || data === undefined ? new Map() : this.partCurrents(current.currents);
  }

  /** The voltage of each net of `sheet` at the last row of a live run. */
  public static moment(sheet: Sheet, live: ResultSummary): ReadonlyMap<string, number> {
    return new Operating(sheet, { summary: undefined, data: undefined }).netValues(live, []);
  }

  /** The current into the first terminal of each part of two that a live run reads at its last row, by identity. */
  public static currentsOfTheMoment(sheet: Sheet, live: ResultSummary): ReadonlyMap<string, number> {
    const subjects = new Subjects(sheet);
    const read = new Map(
      live.readings.flatMap((reading) => {
        const [terminal] = reading.signal.terminals;
        const current = reading.signal.kind === "current" && terminal !== undefined;
        return current && reading.value !== undefined ? [[terminal, reading.value] as const] : [];
      }),
    );
    return new Map(
      sheet.design.components.flatMap((component) => {
        const [first, second, third] = sheet.catalog.terminals(component);
        const two = first !== undefined && second !== undefined && third === undefined;
        const value = two ? read.get(subjects.identified(first.id)) : undefined;
        return value === undefined ? [] : [[component.id, value] as const];
      }),
    );
  }

  /** The voltage from the first to the second terminal of a part of two; none when either is not known. */
  public across(component: Component): number | undefined {
    const nets = Connectivity.of(this.sheet);
    const [first, second] = this.sheet.catalog.terminals(component).map((terminal) => {
      const net = nets.netOfTerminal(terminal.id) ?? "";
      return nets.isGround(net) ? 0 : this.voltages.get(net);
    });
    const known = this.currents.has(component.id) && first !== undefined && second !== undefined;
    return known ? first - second : undefined;
  }

  /** The parts of the result when its values may be shown. */
  private static current({ summary, data }: OperatingResult) {
    const shown = summary?.state === "done" && !summary.superseded && summary.gone === undefined;
    return shown && data?.run === summary.run ? data.parts : undefined;
  }

  /** The sentence about the values. */
  private static said({ summary, data }: OperatingResult): string | undefined {
    if (summary === undefined) {
      return "No operating point yet: run one with F5.";
    }
    if (summary.superseded) {
      return "The last operating point failed, so there are no values.";
    }
    const gone = summary.gone ?? data?.gone;
    if (gone !== undefined) {
      return `No values: ${gone}. Run the operating point again.`;
    }
    if (summary.state !== "done") {
      return "The operating point has no values yet.";
    }
    return summary.stale ? "Changed since the operating point: run it again." : undefined;
  }

  /**
   * The voltages of the nets of the drawing. A net gets the value of a recorded net when it holds terminals of that one
   * alone and every one of those that is still drawn: a net that was joined or cut has none.
   */
  private netValues(summary: ResultSummary | undefined, grounded: readonly string[]): Map<string, number> {
    const subjects = new Subjects(this.sheet);
    const nets = Connectivity.of(this.sheet);
    const drawn = new Map<string, string>();
    const members = new Map<string, string[]>();
    for (const [shown, net] of nets.terminalNets()) {
      const lasting = subjects.identified(shown);
      drawn.set(lasting, net);
      const there = members.get(net);
      if (there === undefined) {
        members.set(net, [lasting]);
      } else {
        there.push(lasting);
      }
    }
    const recorded = (summary?.readings ?? []).filter((reading) => reading.signal.kind === "net");
    const groups = new Map(recorded.flatMap((reading, place) => reading.signal.terminals.map((id) => [id, place])));
    for (const id of grounded) {
      groups.set(id, recorded.length);
    }
    const values = new Map<string, number>();
    for (const [net, there] of members) {
      const found = new Set(there.flatMap((id) => groups.get(id) ?? []));
      const [place] = found;
      const reading = found.size === 1 && place !== undefined ? recorded[place] : undefined;
      const whole = reading?.signal.terminals.every((id) => (drawn.get(id) ?? net) === net) === true;
      // A net with states is written from what its wires hold.
      const said = reading?.coded ?? reading?.value;
      if (!nets.isGround(net) && whole && said !== undefined) {
        values.set(net, said);
      }
    }
    return values;
  }

  /** The currents of the parts of two terminals that are drawn. */
  private partCurrents(recorded: ReadonlyMap<string, number | undefined>): Map<string, number> {
    const values = new Map<string, number>();
    for (const component of this.sheet.design.components) {
      const value = recorded.get(component.id);
      if (value !== undefined && this.sheet.catalog.terminals(component).length === 2) {
        values.set(component.id, value);
      }
    }
    return values;
  }
}
