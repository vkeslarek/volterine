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
    const shown = module.params.filter(
      (param) => param.kind !== "unsupported" && param.kind !== "waveform" && !(param.name in part.sets),
    );
    const common = part.common.flatMap((name) => shown.filter((param) => param.name === name));
    const required = shown.filter((param) => param.required && !part.common.includes(param.name));
    const first = [...common, ...required];
    return new ParamList(
      first,
      shown.filter((param) => !first.includes(param)),
    );
  }

  /** Every param of a module that is not a type a field cannot hold, all of them first: for a waveform. */
  public static all(module: ModuleSpec): ParamList {
    return new ParamList(
      module.params.filter((param) => param.kind !== "unsupported"),
      [],
    );
  }

  /** The others whose name or description holds `search`. */
  public found(search: string): ParamSpec[] {
    const wanted = search.trim().toLowerCase();
    return this.others.filter(
      (param) => param.name.toLowerCase().includes(wanted) || param.description.toLowerCase().includes(wanted),
    );
  }
}
