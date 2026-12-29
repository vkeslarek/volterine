/** The params of a model as the panel lists them: the common ones first, the others behind a search. */

import type { ModuleSpec, ParamSpec, Part } from "./Catalog";

/** The two halves of the panel. */
export class ParamList {
  /** Params shown at once: the common ones of the part, and every one that must be given. */
  public readonly common: readonly ParamSpec[];
  /** The rest. */
  public readonly others: readonly ParamSpec[];

  /** A list with these halves. */
  private constructor(common: readonly ParamSpec[], others: readonly ParamSpec[]) {
    this.common = common;
    this.others = others;
  }

  /** The params of `module` for `part`; those the part fixes and those a field cannot hold are left out. */
  public static of(module: ModuleSpec, part: Part): ParamList {
    const set = new Set([...(part.settings ?? []).map((each) => each.param), part.eachParam]);
    const kept = module.params.filter(
      (param) =>
        param.kind !== "unsupported" &&
        param.kind !== "waveform" &&
        !(param.name in part.sets) &&
        !set.has(param.name) &&
        // Signs are the terminals themselves, set where their count is.
        param.kind !== "signs",
    );
    const shown = kept.map((param) =>
      part.empty?.includes(param.name) === true ? { ...param, required: false, default: "none" } : param,
    );
    const common = part.common.flatMap((name) => shown.filter((param) => param.name === name));
    const required = shown.filter((param) => param.required && !part.common.includes(param.name));
    const first = [...common, ...required];
    return new ParamList(
      first,
      shown.filter((param) => !first.includes(param)),
    );
  }

  /**
   * Every param of a module that is not a type a field cannot hold, all of them first: for a waveform, whose values are
   * in `signal`, the unit of its source.
   */
  public static all(module: ModuleSpec, signal: string | undefined): ParamList {
    const shown = module.params.filter((param) => param.kind !== "unsupported");
    return new ParamList(
      shown.map((param) => (signal !== undefined && param.unit === "V or A" ? { ...param, unit: signal } : param)),
      [],
    );
  }

  /** What a field of `param` is labelled: its title and unit. */
  public static label(param: ParamSpec): string {
    return param.unit === "" ? param.title : `${param.title} (${param.unit})`;
  }

  /** What a field of the param `name` of `module` is labelled. */
  public static labelOf(module: ModuleSpec, name: string): string {
    const found = module.params.find((param) => param.name === name);
    return found === undefined ? name : ParamList.label(found);
  }

  /** The simulator's name, when the title does not already say it. */
  public static code(param: ParamSpec): string | undefined {
    return param.title === param.name ? undefined : param.name;
  }

  /** The others whose title, name or description holds `search`. */
  public found(search: string): ParamSpec[] {
    const wanted = search.trim().toLowerCase();
    return this.others.filter((param) =>
      [param.title, param.name, param.description].some((text) => text.toLowerCase().includes(wanted)),
    );
  }
}
