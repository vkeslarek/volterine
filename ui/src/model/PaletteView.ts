/**
 * What the palette shows: the groups under the type most of their terminals have, a search over everything a part is
 * called by, and the parts that join a wire in hand.
 */

import type { Catalog, Part } from "./Catalog";
import type { Point } from "./Geometry";
import type { Reachable } from "./Reachable";
import type { Tool } from "./Tool";
import type { WireType } from "./WireTypes";

/** How many parts a wire in hand may leave and still have every group open. */
const FEW = 24;

/** A group of the palette with the parts shown in it. */
export interface Group {
  readonly name: string;
  readonly parts: readonly Part[];
}

/** Groups that open one inside another; a fold of one group with its own name is that group. */
export interface Fold {
  readonly name: string;
  readonly groups: readonly Group[];
  /** Whether the groups lie under one name. */
  readonly folded: boolean;
}

/** A heading with the groups under it: the type of wire it stands for, or a heading of its own. */
export interface Section {
  readonly title: string;
  readonly type: WireType | undefined;
  readonly sign: string | undefined;
  readonly folds: readonly Fold[];
}

/** A part a search found. */
export interface Found {
  readonly part: Part;
  /** What of it matched, when the title does not show it. */
  readonly why: string | undefined;
}

/** The parts a search found, group by group, the group of the best first. */
export interface Hits {
  readonly name: string;
  readonly found: readonly Found[];
}

/** What a part is called by, in lower case. */
interface Words {
  readonly title: string;
  readonly names: readonly string[];
  readonly other: readonly string[];
  /** The titles of its params, with their names in the simulator. */
  readonly params: readonly { readonly title: string; readonly name: string; readonly short: string }[];
}

/** What a key in the search asks: another part marked, the marked one taken, or the search left. */
export type SearchKey = { readonly kind: "mark"; readonly marked: number } | { readonly kind: "take" | "leave" };

/** Searching the palette and laying it out. */
export class PaletteView {
  /** The words of each part, read once. */
  private static readonly read = new WeakMap<Part, Words>();

  /**
   * The headings with their groups, the types in the order of the catalog, then the headings of their own. With a wire
   * in hand, only the parts it can end on stay, each group where it always is.
   */
  public static sections(catalog: Catalog, wire?: Reachable): Section[] {
    const { wireTypes, groups, headings = {} } = catalog.data;
    const listed = groups.map((name) => ({ name, parts: catalog.data.parts.filter((part) => part.group === name) }));
    // The heading of a group is that of all its parts, the joining ones or not.
    const types = new Map(listed.map((group) => [group.name, PaletteView.most(catalog, group)]));
    const full = listed
      .map((group) => ({ ...group, parts: group.parts.filter((part) => PaletteView.joins(wire, part)) }))
      .filter((group) => group.parts.length > 0);
    const typed = wireTypes.list.map((type) => {
      const under = full.filter((group) => headings[group.name] === undefined && types.get(group.name) === type);
      return { title: type.title, type, sign: undefined, folds: PaletteView.folds(catalog, under) };
    });
    const own = [...new Set(full.flatMap((group) => headings[group.name]?.title ?? []))].map((title) => {
      const under = full.filter((group) => headings[group.name]?.title === title);
      const sign = headings[under[0]?.name ?? ""]?.sign;
      return { title, type: undefined, sign, folds: PaletteView.folds(catalog, under) };
    });
    return [...typed, ...own].filter((section) => section.folds.length > 0);
  }

  /** The type most terminals of a group's parts have. */
  private static most(catalog: Catalog, group: Group): WireType | undefined {
    const { wireTypes } = catalog.data;
    const counted = new Map<WireType, number>();
    for (const part of group.parts) {
      for (const port of catalog.module(part.models[0] ?? "")?.ports ?? []) {
        const type = wireTypes.namedBy(port.nature);
        if (type !== undefined) {
          counted.set(type, (counted.get(type) ?? 0) + 1);
        }
      }
    }
    const [found] = [...counted].sort((left, right) => right[1] - left[1]);
    return found?.[0] ?? wireTypes.of(wireTypes.marks);
  }

  /** `groups` with those of one fold gathered where the first of them stands. */
  private static folds(catalog: Catalog, groups: readonly Group[]): Fold[] {
    const folds = catalog.data.folds ?? {};
    const names = [...new Set(groups.map((group) => folds[group.name] ?? group.name))];
    return names.map((name) => {
      const inside = groups.filter((group) => (folds[group.name] ?? group.name) === name);
      return { name, groups: inside, folded: inside.some((group) => folds[group.name] !== undefined) };
    });
  }

  /** The parts that answer `search`, best first. A single letter is the letter of SPICE. */
  public static search(catalog: Catalog, search: string): Hits[] {
    const wanted = search.trim().toLowerCase();
    if (wanted === "") {
      return [];
    }
    const ranked = catalog.data.parts
      .flatMap((part) => {
        const hit = PaletteView.hit(catalog, part, wanted);
        return hit === undefined ? [] : [{ part, ...hit }];
      })
      .sort((left, right) => left.rank - right.rank);
    const names = [...new Set(ranked.map(({ part }) => part.group))];
    return names.map((name) => ({ name, found: ranked.filter(({ part }) => part.group === name) }));
  }

  /** How well `part` answers `wanted`, the lower the better, and what of it did; nothing when it does not. */
  private static hit(
    catalog: Catalog,
    part: Part,
    wanted: string,
  ): { rank: number; why: string | undefined } | undefined {
    const words = PaletteView.words(catalog, part);
    const letter = part.letter.toLowerCase() === wanted;
    if (wanted.length === 1) {
      return letter ? { rank: 0, why: undefined } : undefined;
    }
    if (words.title.startsWith(wanted)) {
      return { rank: 0, why: undefined };
    }
    if (words.title.includes(wanted)) {
      return { rank: 1, why: undefined };
    }
    const named = words.names.find((each) => each.includes(wanted));
    if (named !== undefined) {
      return { rank: named.startsWith(wanted) ? 2 : 3, why: named };
    }
    if (words.other.some((each) => each.includes(wanted))) {
      return { rank: 4, why: undefined };
    }
    // Two letters are a name of the simulator in full, not a piece of every title.
    const param = words.params.find(
      (each) =>
        each.name === wanted || (wanted.length > 2 && (each.title.includes(wanted) || each.name.includes(wanted))),
    );
    return param === undefined ? undefined : { rank: param.name === wanted ? 5 : 6, why: param.short };
  }

  /** The words of a part: those of the params of every model it can have among them. */
  private static words(catalog: Catalog, part: Part): Words {
    let found = PaletteView.read.get(part);
    if (found === undefined) {
      const params = new Map<string, Words["params"][number]>();
      for (const param of part.models.flatMap((model) => catalog.module(model)?.params ?? [])) {
        const title = param.title.toLowerCase();
        params.set(`${title} ${param.name}`, { title, name: param.name.toLowerCase(), short: param.name });
      }
      found = {
        title: part.title.toLowerCase(),
        names: (part.names ?? []).map((each) => each.toLowerCase()),
        other: [part.group, part.id, ...part.models].map((each) => each.toLowerCase()),
        params: [...params.values()],
      };
      PaletteView.read.set(part, found);
    }
    return found;
  }

  /** What `key` asks when the part at `marked` of `count` found is marked; nothing for a key that types. */
  public static key(key: string, marked: number, count: number): SearchKey | undefined {
    const last = Math.max(count - 1, 0);
    switch (key) {
      case "ArrowDown":
        return { kind: "mark", marked: Math.min(marked + 1, last) };
      case "ArrowUp":
        return { kind: "mark", marked: Math.max(marked - 1, 0) };
      case "Enter":
        return { kind: "take" };
      case "Escape":
        return { kind: "leave" };
      default:
        return undefined;
    }
  }

  /** Whether `part` has a terminal the wire joins directly; any part without a wire. */
  public static joins(wire: Reachable | undefined, part: Part): boolean {
    return wire === undefined || wire.ports(part).length > 0;
  }

  /** Whether the parts of `sections` are few enough to show every group open. */
  public static few(sections: readonly Section[]): boolean {
    const groups = sections.flatMap((section) => section.folds.flatMap((fold) => fold.groups));
    return groups.reduce((count, group) => count + group.parts.length, 0) <= FEW;
  }

  /** The tool that holds `part`: tied to the wire in hand when that wire has a place to end on it. */
  public static taken(tool: Tool, part: Part, wire: Reachable | undefined): Tool {
    const held: Tool = { kind: "place", part: part.id, turn: part.turn, mirror: false };
    const from: Point | undefined = tool.kind === "wire" ? tool.from : undefined;
    const [port] = wire?.ports(part) ?? [];
    if (from === undefined || port === undefined || tool.kind !== "wire") {
      return held;
    }
    return { ...held, tie: { from, port, laid: tool.laid === true, turned: false } };
  }
}
