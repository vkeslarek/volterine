/**
 * What the palette shows: the groups under the type most of their terminals have, a search over everything a part is
 * called by, and the parts that join a wire in hand.
 */

import type { Catalog, Part } from "./Catalog";
import type { Point } from "./Geometry";
import { Laid } from "./Laid";
import type { Reachable } from "./Reachable";
import { TOOLS, type Tool } from "./Tool";
import type { WireType } from "./WireTypes";

/** What a part whose words are found apart ranks behind every part found by the phrase. */
const SCATTERED = 10;

/** How strongly the ranks of a name answer, from a whole title to another word of the part. */
const STRENGTH: ReadonlyMap<number, number> = new Map([
  [-1, 0],
  [0, 1],
  [1, 1],
  [3, 2],
  [4, 2],
  [5, 3],
  [6, 3],
  [7, 4],
]);

/** The rank from which a part was found by the name of a param alone: behind every name of its own. */
const BY_PARAM = 100;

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

/** Which fold and which group are open: one of each. */
export interface Open {
  readonly fold: string | undefined;
  readonly group: string | undefined;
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
  /** How well it answers, the lower the better. */
  readonly rank: number;
  /** Whether only the name of a param matched it, and nothing the part itself is called. */
  readonly byParam: boolean;
  /** Whether the wire in hand reaches it through a converter alone. */
  readonly through?: boolean;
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
  /** All of those in one text, a line each, to pass over a part none of whose params holds what is searched. */
  readonly all: string;
}

/** What a key in the search asks: another part marked, the marked one taken, or the search left. */
export type SearchKey = { readonly kind: "mark"; readonly marked: number } | { readonly kind: "take" | "leave" };

/** A tool a search finds: it has its own button outside the palette. */
export interface Named {
  readonly title: string;
  readonly tool: Tool;
  /** The symbol of the catalog it is drawn by; none for a tool without one. */
  readonly symbol: string | undefined;
}

/**
 * What a search found, in the order shown: the parts named by it that the wire in hand can reach, those it cannot, and
 * last, apart from both, those that only have a param of such a name.
 */
export interface Apart {
  readonly joining: readonly Hits[];
  readonly others: readonly Hits[];
  readonly params: readonly Hits[];
  readonly paramOthers: readonly Hits[];
}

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
    const wanted = PaletteView.plain(search);
    if (wanted === "") {
      return [];
    }
    const ranked = catalog.data.parts
      .flatMap((part) => {
        const hit = PaletteView.hit(catalog, part, wanted);
        return hit === undefined ? [] : [{ part, ...hit, byParam: hit.rank >= BY_PARAM }];
      })
      // Parts that answer equally well keep the order of the catalog, which has the plain part of a family first.
      .sort((left, right) => PaletteView.strength(left.rank) - PaletteView.strength(right.rank));
    return PaletteView.grouped(ranked);
  }

  /** `found` group by group, the groups in the order in which their first part stands. */
  private static grouped(found: readonly Found[]): Hits[] {
    const names = [...new Set(found.map(({ part }) => part.group))];
    return names.map((name) => ({ name, found: found.filter(({ part }) => part.group === name) }));
  }

  /**
   * The order of two parts found: the one whose name answers more strongly, a title and another name being alike; of
   * two alike the one the wire joins directly; else as they came.
   */
  private static before(left: Found, right: Found): number {
    const strength = PaletteView.strength(left.rank) - PaletteView.strength(right.rank);
    return strength || Number(left.through === true) - Number(right.through === true);
  }

  /** How strongly a rank answers; the words found apart, and params, stay behind. */
  private static strength(rank: number): number {
    if (rank >= BY_PARAM) {
      return rank;
    }
    const apart = rank >= SCATTERED - 1;
    return (STRENGTH.get(apart ? rank - SCATTERED : rank) ?? 0) + (apart ? SCATTERED : 0);
  }

  /**
   * `hits` set apart: by a part's own names or only by a param's, and by whether the wire in hand reaches it, directly
   * or through a converter.
   */
  public static apart(hits: readonly Hits[], wire: Reachable | undefined): Apart {
    const told = hits.map(({ name, found }) => ({
      name,
      found: found.map((each) => ({
        ...each,
        through: wire !== undefined && !PaletteView.joins(wire, each.part) && wire.through(each.part) !== undefined,
      })),
    }));
    const all = told.flatMap(({ found }) => found).sort((left, right) => PaletteView.before(left, right));
    const only = (byParam: boolean, reached: boolean): Hits[] =>
      PaletteView.grouped(
        all.filter(
          (each) => each.byParam === byParam && (each.through || PaletteView.joins(wire, each.part)) === reached,
        ),
      );
    return {
      joining: only(false, true),
      others: only(false, false),
      params: only(true, true),
      paramOthers: only(true, false),
    };
  }

  /** The parts of `apart` in the order shown, which the arrows walk and Enter takes from. */
  public static listed(apart: Apart): Found[] {
    return [apart.joining, apart.others, apart.params, apart.paramOthers].flatMap((hits) =>
      hits.flatMap((group) => group.found),
    );
  }

  /** The tools `search` names: each by the start of one of its words, three letters at least. */
  public static tools(catalog: Catalog, search: string): Named[] {
    const wanted = PaletteView.plain(search);
    const listed: (Named & { readonly words: readonly string[] })[] = [
      { title: "Ground", tool: TOOLS.ground, symbol: "ground", words: ["ground", "gnd"] },
      { title: "Label", tool: TOOLS.label, symbol: undefined, words: ["label", "net name"] },
      { title: "Probe", tool: TOOLS.probe, symbol: undefined, words: ["probe"] },
      ...catalog.data.supplies.map((supply) => ({
        title: supply.title,
        tool: { kind: "supply" as const, supply },
        symbol: supply.symbol,
        words: [PaletteView.plain(supply.title)],
      })),
    ];
    return listed
      .filter(({ words }) => words.some((word) => word === wanted || (wanted.length > 2 && word.startsWith(wanted))))
      .map(({ title, tool, symbol }) => ({ title, tool, symbol }));
  }

  /** Whether `search` asks for nothing: it is empty, or holds blanks and marks between words alone. */
  public static isBlank(search: string): boolean {
    return PaletteView.plain(search) === "";
  }

  /**
   * What Enter takes among `tools` and then `found`: what the arrows chose, else the first, unless only a param's name
   * answers, which is taken only when chosen.
   */
  public static marked(chosen: number | undefined, tools: number, found: readonly Found[]): number | undefined {
    const named = tools > 0 || found[0]?.byParam === false;
    return chosen ?? (named ? 0 : undefined);
  }

  /** Whether there are parts found, and all by the name of a param alone, so that only the arrows take one. */
  public static onlyParams(tools: number, found: readonly Found[]): boolean {
    return found.length > 0 && PaletteView.marked(undefined, tools, found) === undefined;
  }

  /** `text` in lower case, hyphens and other marks between words read as one space. */
  private static plain(text: string): string {
    return text
      .toLowerCase()
      .replace(/[-_,()/\s]+/g, " ")
      .trim();
  }

  /**
   * How well `part` answers `wanted`, the lower the better, and what of it did; nothing when it does not. The phrase as a
   * whole comes first; failing that in the part's own names, each of its words for itself.
   */
  private static hit(
    catalog: Catalog,
    part: Part,
    wanted: string,
  ): { rank: number; why: string | undefined } | undefined {
    const whole = PaletteView.phrase(catalog, part, wanted);
    const pieces = wanted.split(" ");
    if (pieces.length === 1 || (whole !== undefined && whole.rank < BY_PARAM)) {
      return whole;
    }
    const each = pieces.map((piece) => PaletteView.phrase(catalog, part, piece, true));
    const hits = each.flatMap((hit) => hit ?? []);
    if (hits.length < pieces.length) {
      return whole;
    }
    // One word found in a param's name alone makes the whole a hit by a param.
    const apart = { rank: SCATTERED + Math.max(...hits.map((hit) => hit.rank)), why: undefined };
    // A param that holds the phrase says less than the part's own names that hold its words.
    return whole === undefined || apart.rank < BY_PARAM ? apart : whole;
  }

  /**
   * How well `part` answers `wanted` read as one piece: a whole word before the start of one, that before a piece. A
   * single letter alone is the letter of SPICE; `among` other words it is also a word of a name. Two letters are not
   * looked for inside a word.
   */
  private static phrase(
    catalog: Catalog,
    part: Part,
    wanted: string,
    among = false,
  ): { rank: number; why: string | undefined } | undefined {
    const words = PaletteView.words(catalog, part);
    const found = (rank: number, why?: string) => ({ rank, why });
    const whole = (text: string): boolean => ` ${text} `.includes(` ${wanted} `);
    const begins = (text: string): boolean => ` ${text}`.includes(` ${wanted}`);
    const holds = (text: string): boolean => (wanted.length > 2 ? text.includes(wanted) : begins(text));
    if (wanted.length === 1) {
      if (part.letter.toLowerCase() === wanted || (among && whole(words.title))) {
        return found(0);
      }
      const word = among ? words.names.find(whole) : undefined;
      return word === undefined ? undefined : found(1, word);
    }
    if (words.title === wanted) {
      return found(-1);
    }
    if (whole(words.title)) {
      return found(0);
    }
    const named = words.names.find(whole);
    if (named !== undefined) {
      return found(1, named);
    }
    if (begins(words.title)) {
      return found(3);
    }
    const begun = words.names.find(begins);
    if (begun !== undefined) {
      return found(4, begun);
    }
    if (holds(words.title)) {
      return found(5);
    }
    const held = words.names.find(holds);
    if (held !== undefined) {
      return found(6, held);
    }
    if (words.other.some(holds)) {
      return found(7);
    }
    const inside = words.all.includes(wanted);
    const exact = inside ? words.params.find((each) => each.name === wanted) : undefined;
    if (exact !== undefined) {
      return found(BY_PARAM, exact.short);
    }
    // Two letters are a name of the simulator in full, not a piece of every title.
    const param =
      inside && wanted.length > 2 ? words.params.find((each) => holds(each.title) || holds(each.name)) : undefined;
    return param === undefined ? undefined : found(BY_PARAM + 1, param.short);
  }

  /** The words of a part: those of the params of every model it can have among them. */
  private static words(catalog: Catalog, part: Part): Words {
    let found = PaletteView.read.get(part);
    if (found === undefined) {
      const params = new Map<string, Words["params"][number]>();
      for (const param of part.models.flatMap((model) => catalog.module(model)?.params ?? [])) {
        const title = PaletteView.plain(param.title);
        params.set(`${title} ${param.name}`, { title, name: param.name.toLowerCase(), short: param.name });
      }
      found = {
        title: PaletteView.plain(part.title),
        names: (part.names ?? []).map((each) => PaletteView.plain(each)),
        other: [part.group, part.id, ...part.models].map((each) => PaletteView.plain(each)),
        params: [...params.values()],
        all: [...params.values()].map((each) => `${each.title}\n${each.name}`).join("\n"),
      };
      PaletteView.read.set(part, found);
    }
    return found;
  }

  /** What `key` asks when the part at `marked` of `count` found is marked; nothing for a key that types. */
  public static key(key: string, marked: number | undefined, count: number): SearchKey | undefined {
    const last = Math.max(count - 1, 0);
    switch (key) {
      case "ArrowDown":
        return { kind: "mark", marked: marked === undefined ? 0 : Math.min(marked + 1, last) };
      case "ArrowUp":
        return { kind: "mark", marked: Math.max((marked ?? 0) - 1, 0) };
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

  /** What is open until the person chooses: the first group under the heading of `type`, without one the first of all. */
  public static opened(sections: readonly Section[], type?: WireType): Open {
    const section = sections.find((each) => type !== undefined && each.type?.id === type.id) ?? sections[0];
    const fold = section?.folds[0];
    return { fold: fold?.folded === true ? fold.name : undefined, group: fold?.groups[0]?.name };
  }

  /** The tool that holds `part`: tied to the wire in hand when that wire has a place to end on it. */
  public static taken(tool: Tool, part: Part, wire: Reachable | undefined): Tool {
    const held: Tool = { kind: "place", part: part.id, turn: part.turn, mirror: false };
    const from: Point | undefined = tool.kind === "wire" ? tool.from : undefined;
    const laid = Laid.inHand(tool) ?? Laid.nothing();
    const [direct] = wire?.ports(part) ?? [];
    const port = direct ?? wire?.through(part);
    if (from === undefined || port === undefined || tool.kind !== "wire") {
      return held;
    }
    const tie = { from, port, laid, turned: false, fitted: wire?.fitted(part, port) };
    return { ...held, tie: direct === undefined ? { ...tie, through: true } : tie };
  }
}
