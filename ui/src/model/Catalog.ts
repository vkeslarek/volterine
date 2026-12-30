/** The parts of the palette, their symbols and the params Piperine reflects, as the backend answers them. */

import { Json } from "./Json";
import { DesignReader, type Component, type Params, type Waveform } from "./Design";
import { DRIVERS, TERMINAL_SHAPES, WireTypes, type Converters, type WireType } from "./WireTypes";
import { Geometry, type Box, type Point } from "./Geometry";
import { Sizing } from "./Sizing";

/** The types of a param as a field holds them. */
export const PARAM_KINDS = [
  "real",
  "integer",
  "boolean",
  "choice",
  "points",
  "bits",
  "numbers",
  "signs",
  "matrix",
  "words",
  "waveform",
  "text",
  "unsupported",
] as const;

/** One param of a module. */
export interface ParamSpec {
  readonly name: string;
  /** What the panel calls it. */
  readonly title: string;
  /** Its unit, empty when it has none. */
  readonly unit: string;
  readonly kind: (typeof PARAM_KINDS)[number];
  readonly writtenType: string;
  readonly default: string | undefined;
  readonly condition: string | undefined;
  readonly description: string;
  readonly required: boolean;
  readonly variants: readonly string[];
}

/** One port of a module. */
export interface PortSpec {
  readonly name: string;
  /** The type it is written with. */
  readonly nature: string;
  /** Whether its value leaves the module, when it says which way it goes. */
  readonly gives: boolean;
}

/** One module. */
export interface ModuleSpec {
  readonly name: string;
  readonly ports: readonly PortSpec[];
  readonly params: readonly ParamSpec[];
}

/** A port that a param of a part makes longer or shorter. */
export interface Repeats {
  readonly array: string;
  readonly param: string;
  readonly title: string;
  readonly least: number;
  readonly most: number;
  /** The only counts allowed, when not every one between the two is. */
  readonly among?: readonly number[] | undefined;
  /** Whether the elements are two to the power of the param. */
  readonly ofTwo?: boolean | undefined;
  /** The setting whose bits the elements share: the param then lists the width of each. */
  readonly groupsOf?: string | undefined;
}

/** A whole number of a part that no module takes as a param: a width in bits. */
export interface Setting {
  readonly param: string;
  readonly title: string;
  readonly least: number;
  readonly most: number;
  /** Why it may be no more. */
  readonly why?: string | undefined;
}

/** What a generic of a module is for a component. */
export type Size =
  | { readonly kind: "param" | "log2" | "length"; readonly param: string }
  | { readonly kind: "span"; readonly low: string; readonly high: string; readonly of: string }
  | { readonly kind: "pairs" | "rows" | "count" | "row_bits" | "two_to"; readonly param: string }
  | { readonly kind: "element" };

/** What a part says of one of its params that is a table. */
export interface GridRules {
  /** The titles of the columns; none where there are as many as another table says. */
  readonly columns: readonly string[];
  /** The drawing beside it: `curve` or `states`. */
  readonly picture?: string | undefined;
  readonly rising: boolean;
  readonly fromZero: boolean;
  readonly least: number;
  readonly rowsAs?: string | undefined;
  readonly columnsAs?: string | undefined;
  /** Whether a table left out is all zeros. */
  readonly blank: boolean;
  /** The setting that says how many inputs a truth table has. */
  readonly truth?: string | undefined;
  readonly states: boolean;
  readonly addressBits?: string | undefined;
  readonly wordBits?: string | undefined;
}

/** One part of the palette. */
export interface Part {
  readonly id: string;
  readonly group: string;
  readonly title: string;
  /** Other names a person may look for it by. */
  readonly names?: readonly string[] | undefined;
  readonly letter: string;
  readonly symbol: string;
  readonly models: readonly string[];
  readonly ports: readonly string[];
  /** The ports that give the value of their nets, where the type of their wires cannot say it. */
  readonly outputs?: readonly string[] | undefined;
  /** The list params that may be left empty. */
  readonly empty?: readonly string[] | undefined;
  /** A param that numbers the parts that share it. */
  readonly numbered: string | undefined;
  readonly sets: Readonly<Record<string, readonly string[]>>;
  /** The array port whose length a param of the part sets. */
  readonly repeats: Repeats | undefined;
  /** The array ports that are one terminal each, a wire of as many bits as the generic `N`. */
  readonly wires?: readonly string[] | undefined;
  /** The generics of its modules, by name. */
  readonly sizes?: Readonly<Record<string, Size>> | undefined;
  /** The params that are tables. */
  readonly grids?: Readonly<Record<string, GridRules>> | undefined;
  readonly settings?: readonly Setting[] | undefined;
  /** The output the sheet shows beside the part after a transient or a DC sweep. */
  readonly shows?: Shows | undefined;
  /** For a part written one instance to each output, the param that tells each which it is. */
  readonly eachParam?: string | undefined;
  readonly starts: Params;
  readonly common: readonly string[];
  /** What is written under its symbol: phrases with `{param:unit}`. */
  readonly caption: readonly string[];
  /** Whether each phrase of the caption has its own line. */
  readonly stacked: boolean;
  /** What a person should know of the part that its title does not say. */
  readonly help: string | undefined;
  readonly waveform: string | undefined;
  readonly waveformStarts: Params;
  readonly hasWaveform: boolean;
  /** Whether it is constant, so that no waveform is offered. */
  readonly constant: boolean;
  /** The quarter turns it is placed with. */
  readonly turn: number;
  /** The unit of what a source gives: `V` or `A`. */
  readonly signal: string | undefined;
}

/** The output whose last value a part shows beside itself after a run. */
export interface Shows {
  readonly output: string;
  /** Written after the number; empty for a number of the sheet's own. */
  readonly unit: string;
}

/** One stroke or mark of a symbol, in grid steps. */
export type Stroke =
  | { readonly kind: "line" | "dashed"; readonly ends: readonly [number, number, number, number] }
  | { readonly kind: "path" | "fill"; readonly data: string }
  | { readonly kind: "circle"; readonly centre: Point; readonly radius: number }
  | { readonly kind: "text" | "label"; readonly at: Point; readonly text: string }
  | { readonly kind: "upright"; readonly at: Point; readonly data: string };

/** The drawing of a part. */
export interface SymbolShape {
  readonly pins: readonly Point[];
  readonly bounds: Box;
  readonly draw: readonly Stroke[];
  /** The value drawn in the body, for a part that is one value. */
  readonly holds?:
    | {
        readonly param: string;
        /** The body with a short value: left, top, right and the bottom. It grows to the left. */
        readonly frame: Box;
        /** What is written for a value that is not written as it is. */
        readonly written: Readonly<Record<string, string>>;
      }
    | undefined;
  /** Where on the body the leads of a repeated port end; its one pin in `pins` gives their place across. */
  readonly repeat:
    | {
        readonly to: number;
        /** Whether the pins run downwards in order. */
        readonly down?: boolean | undefined;
        /** The body of a `down` layout: left, top, right and the least bottom. */
        readonly frame?: Box | undefined;
        /** Where the name of each element is written: across, and above its lead. */
        readonly labelAt?: Point | undefined;
        /** The param whose characters are written one beside each pin, such as the signs of a sum. */
        readonly marks?: string | undefined;
      }
    | undefined;
}

/** A supply symbol: a net label drawn as a bar. */
export interface Supply {
  readonly title: string;
  readonly label: string;
  readonly symbol: string;
}

/** The waveforms of the sources. */
export interface Waveforms {
  readonly models: readonly string[];
  readonly starts: Readonly<Record<string, Params>>;
  /** What is written under a source that has each. */
  readonly captions: Readonly<Record<string, readonly string[]>>;
}

/** A terminal of a placed part. */
export interface Terminal {
  readonly id: string;
  readonly port: string;
  /** The name the symbol shows at it, else that of the port. */
  readonly shown: string;
  readonly at: Point;
  /** The id of its wire type. */
  readonly wireType: string;
  /** Whether it gives the value of its net. */
  readonly drives: boolean;
  /** The bits its wire carries: 1 but for a bus. */
  readonly width: number;
  /** The degrees its value points at, from the right, for a shape that points. */
  readonly pointing: number;
}

/** A heading of the palette that no type of wire names. */
export interface OwnHeading {
  readonly title: string;
  /** The character before it. */
  readonly sign: string;
}

/** What the catalog holds. */
export interface CatalogData {
  readonly groups: readonly string[];
  /** The fold of each group that lies in one. */
  readonly folds?: Readonly<Record<string, string>> | undefined;
  /** The heading of each group that has one of its own. */
  readonly headings?: Readonly<Record<string, OwnHeading>> | undefined;
  readonly parts: readonly Part[];
  readonly symbols: Readonly<Record<string, SymbolShape>>;
  readonly modules: Readonly<Record<string, ModuleSpec>>;
  readonly waveforms: Waveforms;
  readonly supplies: readonly Supply[];
  readonly modelStarts: Readonly<Record<string, Params>>;
  readonly wireTypes: WireTypes;
  readonly keptNames: KeptNames;
}

/** The names the simulator keeps for itself: from all that is drawn, from parts and nets, and from parts alone. */
export interface KeptNames {
  readonly words: readonly string[];
  readonly everywhere: readonly string[];
  readonly parts: readonly string[];
}

/** The width of a character of a value drawn in a body, and what is left beside it, in grid steps. */
const HELD = { character: 0.55, margin: 0.8 };

/** The parts and models. */
export class Catalog {
  /** What it holds. */
  public readonly data: CatalogData;
  /** The terminals of each component already asked for. */
  private readonly placed = new WeakMap<Component, readonly Terminal[]>();
  /** Parts by id. */
  private readonly byId: ReadonlyMap<string, Part>;
  /** The symbols of parts with a repeated port, by symbol and number of pins. */
  private readonly stretched = new Map<string, SymbolShape>();

  /** A catalog of `data`. */
  public constructor(data: CatalogData) {
    this.data = data;
    this.byId = new Map(data.parts.map((part) => [part.id, part]));
  }

  /** The part with id `id`. */
  public part(id: string): Part | undefined {
    return this.byId.get(id);
  }

  /** The module named `name`. */
  public module(name: string): ModuleSpec | undefined {
    return this.data.modules[name];
  }

  /** The symbol with id `id`. */
  public symbol(id: string): SymbolShape | undefined {
    return this.data.symbols[id];
  }

  /** How many terminals the repeated port of `part` has in `component`. */
  public count(part: Part, component: Component): number {
    return new Sizing(part, component.params).count();
  }

  /** The symbol of a component, with the pins, leads and names of its repeated port. */
  public symbolOf(component: Component): SymbolShape | undefined {
    const part = this.part(component.part);
    return part === undefined
      ? undefined
      : this.shapeOf(part, new Sizing(part, component.params), component.turn % 2 !== 0);
  }

  /** The symbol of a part as it is placed, for the palette. */
  public glyphOf(part: Part): SymbolShape | undefined {
    return this.shapeOf(part, new Sizing(part, part.starts), false);
  }

  /** The symbol of `part` in the shape `sizing` gives it; `upright` when it is turned by a quarter. */
  private shapeOf(part: Part, sizing: Sizing, upright: boolean): SymbolShape | undefined {
    const symbol = this.symbol(part.symbol);
    if (symbol?.holds !== undefined) {
      return this.filled(part.symbol, symbol, symbol.holds, sizing.text(symbol.holds.param) ?? "", upright);
    }
    if (symbol === undefined || part.repeats === undefined || symbol.repeat === undefined) {
      return symbol;
    }
    const names = Array.from({ length: sizing.count() }, (_, place) => sizing.label(place));
    const { marks: named } = symbol.repeat;
    const marks = named === undefined ? "" : (sizing.text(named) ?? "");
    const key = `${part.symbol} ${names.join(" ")} ${marks}`;
    let found = this.stretched.get(key);
    if (found === undefined) {
      found = Catalog.stretch(symbol, part.ports.indexOf(part.repeats.array), symbol.repeat, names, marks);
      this.stretched.set(key, found);
    }
    return found;
  }

  /** `symbol` with `value` written in its body. */
  private filled(
    id: string,
    symbol: SymbolShape,
    holds: NonNullable<SymbolShape["holds"]>,
    value: string,
    upright: boolean,
  ): SymbolShape {
    const key = `${id} ${String(upright)} ${value}`;
    let found = this.stretched.get(key);
    if (found === undefined) {
      found = Catalog.hold(symbol, holds, holds.written[value] ?? value, upright);
      this.stretched.set(key, found);
    }
    return found;
  }

  /**
   * `symbol` with a body that holds `text` in its middle. The text stays level however the part is turned, so the body
   * grows along the axis that lies across the sheet: its own width, or its height when it is turned by a quarter.
   */
  private static hold(
    symbol: SymbolShape,
    holds: NonNullable<SymbolShape["holds"]>,
    text: string,
    upright: boolean,
  ): SymbolShape {
    const [left, north, east, south] = Catalog.grown(holds.frame, text.length * HELD.character + HELD.margin, upright);
    const body: Stroke = {
      kind: "path",
      data: `M${String(left)} ${String(north)} H${String(east)} V${String(south)} H${String(left)} Z`,
    };
    const written: Stroke = { kind: "text", at: [(left + east) / 2, (north + south) / 2], text };
    const [first, top, last, bottom] = symbol.bounds;
    return {
      ...symbol,
      bounds: [Math.min(first, left), Math.min(top, north), last, Math.max(bottom, south)],
      draw: [body, ...symbol.draw, written],
      holds: undefined,
    };
  }

  /** `frame` made to take `wide`: longer to the left, or taller about its middle when it is `upright`. */
  private static grown([west, north, east, south]: Box, wide: number, upright: boolean): Box {
    if (!upright) {
      return [Math.min(west, east - wide), north, east, south];
    }
    const middle = (north + south) / 2;
    const half = Math.max(south - north, wide) / 2;
    return [west, middle - half, east, middle + half];
  }

  /** The height of a repeated pin from that of the symbol's one: downwards in order, or -1, 1, -3, 3 and so on. */
  public static repeatedHeight(place: number, down = false): number {
    if (down) {
      return 2 * place;
    }
    const out = 2 * Math.floor(place / 2) + 1;
    return place % 2 === 0 ? -out : out;
  }

  /** `symbol` whose pin at `place` is one pin to each of `names`, each with its lead to the body. */
  private static stretch(
    symbol: SymbolShape,
    place: number,
    repeat: NonNullable<SymbolShape["repeat"]>,
    names: readonly string[],
    marks: string,
  ): SymbolShape {
    const [x, y] = symbol.pins[place] ?? [0, 0];
    const { to, frame, labelAt } = repeat;
    const added = names.map((_, each): Point => [x, y + Catalog.repeatedHeight(each, repeat.down)]);
    const heights = added.map((pin) => pin[1]);
    const [top, bottom] = [Math.min(...heights), Math.max(...heights)];
    const leads = added.map((pin): Stroke => ({ kind: "line", ends: [x, pin[1], to, pin[1]] }));
    const [left, lowest, right, highest] = symbol.bounds;
    const pins = [...symbol.pins.slice(0, place), ...added, ...symbol.pins.slice(place + 1)];
    if (frame === undefined) {
      const bar: Stroke = { kind: "line", ends: [to, top, to, bottom] };
      const signs = added.slice(0, marks.length).map((pin, each): Stroke => {
        const text = marks[each] === "-" ? "\u2212" : "+";
        return { kind: "text", at: [to - 0.45, pin[1] - 0.45], text };
      });
      return {
        pins,
        bounds: [left, Math.min(lowest, top - 0.5), right, Math.max(highest, bottom + 0.5)],
        draw: [...symbol.draw, ...leads, bar, ...signs],
        repeat: undefined,
      };
    }
    const [west, north, east, least] = frame;
    const south = Math.max(least, bottom + 0.8);
    const body: Stroke = {
      kind: "path",
      data: `M${String(west)} ${String(north)} H${String(east)} V${String(south)} H${String(west)} Z`,
    };
    const labels = added.map((pin, each): Stroke => ({
      kind: "text",
      at: [labelAt?.[0] ?? 0, pin[1] + (labelAt?.[1] ?? 0)],
      text: names[each] ?? "",
    }));
    return {
      pins,
      bounds: [left, lowest, right, Math.max(highest, south)],
      draw: [body, ...symbol.draw, ...leads, ...labels],
      repeat: undefined,
    };
  }

  /** The names of the ports of a component, in the order of the pins of its symbol. */
  public portsOf(component: Component): readonly string[] {
    const part = this.part(component.part);
    if (part?.repeats === undefined) {
      return part?.ports ?? [];
    }
    const { array } = part.repeats;
    const count = this.count(part, component);
    return part.ports.flatMap((name) =>
      name === array ? Array.from({ length: count }, (_, each) => `${name}[${String(each)}]`) : [name],
    );
  }

  /** The terminals of a component, in the order of its symbol's pins. */
  public terminals(component: Component): readonly Terminal[] {
    let found = this.placed.get(component);
    if (found === undefined) {
      found = this.pinned(component);
      this.placed.set(component, found);
    }
    return found;
  }

  /** The terminals of `component`, worked out. */
  private pinned(component: Component): readonly Terminal[] {
    const ports = this.portsOf(component);
    const module = this.module(component.model);
    const { wireTypes } = this.data;
    const part = this.part(component.part);
    const sizing = part === undefined ? undefined : new Sizing(part, component.params);
    const shape = this.symbolOf(component);
    const pins = shape?.pins ?? [];
    const body = shape?.bounds ?? [-1, -1, 1, 1];
    return pins.map((pin, place) => {
      const port = ports[place] ?? "";
      const base = port.split("[")[0];
      const spec = module?.ports.find((each) => each.name === base);
      const type = spec === undefined ? undefined : wireTypes.namedBy(spec.nature);
      const drives = type?.drivers === "one" && spec?.gives === true;
      const at = Geometry.placed(pin, component, component.at);
      // The value goes away from the part through an output and towards it through an input.
      const out = Geometry.placed(Geometry.facing(pin, body), component, [0, 0]);
      const outward = Math.atan2(out[1], out[0]);
      const pointing = (Math.round(((drives ? outward : outward + Math.PI) * 2) / Math.PI) * 90 + 360) % 360;
      const width = spec === undefined ? 1 : (sizing?.width(port, spec.nature) ?? 1);
      const id = `${component.name}.${port}`;
      const shown = (shape === undefined ? undefined : Geometry.said(shape.draw, pin, body)) ?? port;
      return { id, port, shown, at, wireType: type?.id ?? wireTypes.marks, drives, pointing, width };
    });
  }

  /** Whether the terminal `terminal` of `component` gives the value of its net, by its type or by its part. */
  public gives(component: Component, terminal: Terminal): boolean {
    return terminal.drives || (this.part(component.part)?.outputs?.includes(terminal.port) ?? false);
  }

  /** The rectangle a component's symbol covers on the sheet. */
  public bounds(component: Component): Box {
    const shape = this.symbolOf(component)?.bounds ?? [-1, -1, 1, 1];
    const corner = (x: number, y: number): Point => Geometry.placed([x, y], component, component.at);
    return Geometry.box(corner(shape[0], shape[1]), corner(shape[2], shape[3]));
  }

  /** The params a part starts with when it is modelled by `model`: those the model has. */
  public startingParams(part: Part, model: string): Params {
    const module = this.module(model);
    const has = (name: string): boolean => module?.params.some((param) => param.name === name) ?? false;
    const wanted = { ...part.starts, ...this.data.modelStarts[model] };
    const counted = [part.repeats?.param, ...(part.settings ?? []).map((each) => each.param)];
    return Object.fromEntries(Object.entries(wanted).filter(([name]) => has(name) || counted.includes(name)));
  }

  /** The waveform a placed source of `part` starts with. */
  public startingWaveform(part: Part): Waveform | undefined {
    if (part.waveform === undefined) {
      return undefined;
    }
    const params = { ...this.data.waveforms.starts[part.waveform], ...part.waveformStarts };
    return { model: part.waveform, params };
  }

  /** `component` modelled by `model`: params the new model also has are kept, the others dropped. */
  public remodelled(component: Component, model: string): Component {
    const module = this.module(model);
    const part = this.part(component.part);
    const has = (name: string): boolean => module?.params.some((param) => param.name === name) ?? false;
    const kept = Object.fromEntries(Object.entries(component.params).filter(([name]) => has(name)));
    const needed = part === undefined ? {} : { ...this.data.modelStarts[model] };
    return { ...component, model, params: { ...needed, ...kept } };
  }
}

/** Reads the catalog from an answer of the backend. */
export class CatalogReader {
  /** The catalog in `json`. */
  public static read(json: Json): Catalog {
    const waveforms = json.field("waveforms");
    return new Catalog({
      groups: json.field("groups").list((each) => each.text()),
      folds: json.field("folds").record((each) => each.text()),
      headings: json.field("headings").record((each) => ({
        title: each.field("title").text(),
        sign: each.field("sign").text(),
      })),
      parts: json.field("parts").list((each) => CatalogReader.part(each)),
      symbols: json.field("symbols").record((each) => CatalogReader.symbol(each)),
      modules: json.field("modules").record((each) => CatalogReader.module(each)),
      waveforms: {
        models: waveforms.field("models").list((each) => each.text()),
        starts: waveforms.field("starts").record((each) => each.record((value) => value.text())),
        captions: waveforms.field("captions").record((each) => each.list((value) => value.text())),
      },
      supplies: json.field("supplies").list((each) => ({
        title: each.field("title").text(),
        label: each.field("label").text(),
        symbol: each.field("symbol").text(),
      })),
      modelStarts: json.field("model_starts").record((each) => each.record((value) => value.text())),
      wireTypes: CatalogReader.wireTypes(json.field("wire_types")),
      keptNames: CatalogReader.keptNames(json.field("kept_names")),
    });
  }

  /** The names the simulator keeps. */
  private static keptNames(json: Json): KeptNames {
    const names = (field: string): string[] => json.field(field).list((value) => value.text());
    return { words: names("words"), everywhere: names("everywhere"), parts: names("parts") };
  }

  /** The types of wire. */
  private static wireTypes(json: Json): WireTypes {
    const list = json.field("types").list((each): WireType => {
      const probe = each.field("probe");
      const texts = (name: string): string[] => each.field(name).list((value) => value.text());
      return {
        id: each.field("id").text(),
        title: each.field("title").text(),
        natures: texts("natures"),
        rank: each.field("rank").number(),
        joins: texts("joins"),
        drivers: each.field("drivers").choice(DRIVERS),
        terminal: each.field("terminal").choice(TERMINAL_SHAPES),
        line: each.field("line").text(),
        linePercent: each.field("line_percent").number(),
        double: each.field("double").optional((value) => value.boolean()) ?? false,
        states: each.field("states").optional((value) => value.list((state) => state.field("text").text())),
        widePercent: each.field("wide_percent").number(),
        whole: each.field("whole").optional((value) => value.boolean()) ?? false,
        terminalPixels: each.field("terminal_pixels").number(),
        label: each.field("label").text(),
        probe: {
          letter: probe.field("letter").text(),
          token: probe.field("token").text(),
          unit: probe.field("unit").text(),
          current: probe.field("current").boolean(),
        },
        constant: each.field("constant").optional((value) => value.text()),
        resize: each.field("resize").optional((value) => ({
          wider: value.field("wider").list((part) => part.text()),
          narrower: value.field("narrower").list((part) => part.text()),
        })),
        converters:
          each.field("converters").optional((value) => value.record((pair) => CatalogReader.converters(pair))) ?? {},
      };
    });
    return new WireTypes(json.field("grounds_and_supplies").text(), list);
  }

  /** The converters between two types. */
  private static converters(json: Json): Converters {
    return {
      from: json.field("from").list((each) => each.text()),
      to: json.field("to").list((each) => each.text()),
    };
  }

  /** Params of a part, empty when missing. */
  private static params(json: Json): Params {
    return json.optional((each) => each.record((value) => value.text())) ?? {};
  }

  /** A part. */
  private static part(json: Json): Part {
    const texts = (name: string): string[] => json.field(name).list((each) => each.text());
    return {
      id: json.field("id").text(),
      group: json.field("group").text(),
      title: json.field("title").text(),
      names: json.field("names").optional((each) => each.list((value) => value.text())),
      letter: json.field("letter").text(),
      symbol: json.field("symbol").text(),
      models: texts("models"),
      ports: texts("ports"),
      outputs: json.field("outputs").optional((each) => each.list((value) => value.text())),
      empty: texts("empty"),
      numbered: json.field("numbered").optional((each) => each.text()),
      sets: json.field("sets").record((each) => each.list((value) => value.text())),
      repeats: json.field("repeats").optional((each) => ({
        array: each.field("array").text(),
        param: each.field("param").text(),
        title: each.field("title").text(),
        least: each.field("least").number(),
        most: each.field("most").number(),
        among: each.field("among").optional((value) => value.list((each) => each.number())) ?? [],
        ofTwo: each.field("of_two").optional((value) => value.boolean()) ?? false,
        groupsOf: each.field("groups_of").optional((value) => value.text()),
      })),
      wires: json.field("wires").optional((value) => value.list((port) => port.text())) ?? [],
      sizes: json.field("sizes").optional((each) => each.record((value) => CatalogReader.size(value))) ?? {},
      grids: json.field("grids").optional((each) => each.record((value) => CatalogReader.grid(value))) ?? {},
      eachParam: json.field("each").optional((each) => each.field("at").text()),
      settings:
        json.field("settings").optional((list) =>
          list.list((each) => ({
            param: each.field("param").text(),
            title: each.field("title").text(),
            least: each.field("least").number(),
            most: each.field("most").number(),
            why: each.field("why").optional((value) => value.text()),
          })),
        ) ?? [],
      shows: json.field("shows").optional((each) => ({
        output: each.field("output").text(),
        unit: each.field("unit").text(),
      })),
      starts: CatalogReader.params(json.field("starts")),
      common: texts("common"),
      caption: json.field("caption").optional((each) => each.list((value) => value.text())) ?? [],
      stacked: json.field("stacked").optional((each) => each.boolean()) ?? false,
      help: json.field("help").optional((each) => each.text()),
      waveform: json.field("waveform").optional((each) => each.text()),
      waveformStarts: CatalogReader.params(json.field("waveform_starts")),
      hasWaveform: json.field("has_waveform").boolean(),
      constant: json.field("constant").boolean(),
      turn: json.field("turn").number(),
      signal: json.field("signal").optional((each) => each.text()),
    };
  }

  /** What a part says of a table. */
  private static grid(json: Json): GridRules {
    const text = (name: string) => json.field(name).optional((each) => each.text());
    const flag = (name: string) => json.field(name).optional((each) => each.boolean()) ?? false;
    return {
      columns: json.field("columns").list((each) => each.text()),
      picture: text("picture"),
      rising: flag("rising"),
      fromZero: flag("from_zero"),
      least: json.field("least").optional((each) => each.number()) ?? 0,
      rowsAs: text("rows_as"),
      columnsAs: text("columns_as"),
      blank: flag("blank"),
      truth: text("truth"),
      states: flag("states"),
      addressBits: text("address_bits"),
      wordBits: text("word_bits"),
    };
  }

  /** What a generic is: a name of a param, or an object that says how it is worked out. */
  private static size(json: Json): Size {
    const form = json.optional((value) => value.either());
    if (typeof form === "string") {
      return { kind: "param", param: form };
    }
    const span = json.field("span").optional((value) => value.list((each) => each.text()));
    if (span !== undefined) {
      return { kind: "span", low: span[0] ?? "", high: span[1] ?? "", of: json.field("of").text() };
    }
    for (const kind of ["log2", "length", "pairs", "rows", "count", "row_bits", "two_to"] as const) {
      const param = json.field(kind).optional((value) => value.text());
      if (param !== undefined) {
        return { kind, param };
      }
    }
    return { kind: "element" };
  }

  /** A symbol. */
  private static symbol(json: Json): SymbolShape {
    const [left, top, width, height] = json.field("box").list((each) => each.number());
    return {
      pins: json.field("pins").list((each) => DesignReader.point(each)),
      bounds: [left ?? 0, top ?? 0, (left ?? 0) + (width ?? 0), (top ?? 0) + (height ?? 0)],
      draw: json.field("draw").list((each) => CatalogReader.stroke(each)),
      holds: json.field("holds").optional((each) => ({
        param: each.field("param").text(),
        frame: CatalogReader.frame(each.field("frame")),
        written: each.field("written").optional((value) => value.record((word) => word.text())) ?? {},
      })),
      repeat: json.field("repeat").optional((each) => ({
        to: each.field("to").number(),
        down: each.field("down").optional((value) => value.boolean()) ?? false,
        frame: each.field("frame").optional((value) => CatalogReader.frame(value)),
        labelAt: each.field("label_at").optional((value) => DesignReader.point(value)),
        marks: each.field("marks").optional((value) => value.text()),
      })),
    };
  }

  /** The four numbers of the body of a repeated port. */
  private static frame(json: Json): Box {
    const [left, top, right, bottom] = json.list((each) => each.number());
    return [left ?? 0, top ?? 0, right ?? 0, bottom ?? 0];
  }

  /** One stroke, written as a list that starts with its kind. */
  private static stroke(json: Json): Stroke {
    const parts = json.list((each) => each);
    const kind = (parts[0] ?? json).choice(["line", "dashed", "path", "fill", "circle", "text", "label", "upright"]);
    const number = (place: number): number => (parts[place] ?? json).number();
    const text = (place: number): string => (parts[place] ?? json).text();
    switch (kind) {
      case "line":
      case "dashed":
        return { kind, ends: [number(1), number(2), number(3), number(4)] };
      case "path":
      case "fill":
        return { kind, data: text(1) };
      case "circle":
        return { kind, centre: [number(1), number(2)], radius: number(3) };
      case "text":
      case "label":
        return { kind, at: [number(1), number(2)], text: text(3) };
      case "upright":
        return { kind, at: [number(1), number(2)], data: text(3) };
    }
  }

  /** A module. */
  private static module(json: Json): ModuleSpec {
    return {
      name: json.field("name").text(),
      ports: json.field("ports").list((each) => ({
        name: each.field("name").text(),
        nature: each.field("nature").text(),
        gives: each.field("direction").optional((value) => value.text()) === "out",
      })),
      params: json.field("params").list((each) => ({
        name: each.field("name").text(),
        title: each.field("title").text(),
        unit: each.field("unit").text(),
        kind: each.field("kind").choice(PARAM_KINDS),
        writtenType: each.field("written_type").text(),
        default: each.field("default").optional((value) => value.text()),
        condition: each.field("condition").optional((value) => value.text()),
        description: each.field("description").text(),
        required: each.field("required").boolean(),
        variants: each.field("variants").list((value) => value.text()),
      })),
    };
  }
}
