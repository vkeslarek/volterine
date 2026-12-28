/** The parts of the palette, their symbols and the params Piperine reflects, as the backend answers them. */

import { Json } from "./Json";
import { DesignReader, type Component, type Params, type Waveform } from "./Design";
import { Geometry, type Box, type Point } from "./Geometry";

/** The types of a param as a field holds them. */
export const PARAM_KINDS = ["real", "integer", "boolean", "choice", "points", "waveform", "unsupported"] as const;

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

/** One module. */
export interface ModuleSpec {
  readonly name: string;
  readonly params: readonly ParamSpec[];
}

/** One part of the palette. */
export interface Part {
  readonly id: string;
  readonly group: string;
  readonly title: string;
  readonly letter: string;
  readonly symbol: string;
  readonly models: readonly string[];
  readonly ports: readonly string[];
  /** A param that numbers the parts that share it. */
  readonly numbered: string | undefined;
  readonly sets: Readonly<Record<string, readonly string[]>>;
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
  readonly at: Point;
}

/** What the catalog holds. */
export interface CatalogData {
  readonly groups: readonly string[];
  readonly parts: readonly Part[];
  readonly symbols: Readonly<Record<string, SymbolShape>>;
  readonly modules: Readonly<Record<string, ModuleSpec>>;
  readonly waveforms: Waveforms;
  readonly supplies: readonly Supply[];
  readonly modelStarts: Readonly<Record<string, Params>>;
}

/** The parts and models. */
export class Catalog {
  /** What it holds. */
  public readonly data: CatalogData;
  /** The terminals of each component already asked for. */
  private readonly placed = new WeakMap<Component, readonly Terminal[]>();
  /** Parts by id. */
  private readonly byId: ReadonlyMap<string, Part>;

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

  /** The symbol of a component. */
  public symbolOf(component: Component): SymbolShape | undefined {
    const part = this.part(component.part);
    return part === undefined ? undefined : this.symbol(part.symbol);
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
    const part = this.part(component.part);
    const pins = this.symbolOf(component)?.pins ?? [];
    return pins.map((pin, place) => {
      const port = part?.ports[place] ?? "";
      return { id: `${component.name}.${port}`, port, at: Geometry.placed(pin, component, component.at) };
    });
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
    return Object.fromEntries(Object.entries(wanted).filter(([name]) => has(name)));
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
    });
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
      letter: json.field("letter").text(),
      symbol: json.field("symbol").text(),
      models: texts("models"),
      ports: texts("ports"),
      numbered: json.field("numbered").optional((each) => each.text()),
      sets: json.field("sets").record((each) => each.list((value) => value.text())),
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

  /** A symbol. */
  private static symbol(json: Json): SymbolShape {
    const [left, top, width, height] = json.field("box").list((each) => each.number());
    return {
      pins: json.field("pins").list((each) => DesignReader.point(each)),
      bounds: [left ?? 0, top ?? 0, (left ?? 0) + (width ?? 0), (top ?? 0) + (height ?? 0)],
      draw: json.field("draw").list((each) => CatalogReader.stroke(each)),
    };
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
