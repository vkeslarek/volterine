/** What an edit may not join: nets of types that do not join, said in words with what would join them. */

import { NetTypes, type Clash, type Member, type Mismatch } from "./NetTypes";
import { Sheet } from "./Sheet";
import { WireTypes } from "./WireTypes";

/** The check of an edit's joins. */
export class Joining {
  /** Why `after` may not follow `before`: the first pair it puts on one net that may not share it. */
  public static refusal(before: Sheet, after: Sheet): string | undefined {
    const [from, to] = [Joining.drawn(before), Joining.drawn(after)];
    const known = new Set(
      NetTypes.of(from)
        .clashes()
        .map((clash) => Joining.pair(clash)),
    );
    const made = NetTypes.of(to)
      .clashes()
      .find((clash) => !known.has(Joining.pair(clash)));
    return made === undefined ? Joining.widths(from, to) : Joining.said(to, made);
  }

  /** Why the widths of `after` may not follow `before`: the first pair it puts on one net that differ. */
  private static widths(before: Sheet, after: Sheet): string | undefined {
    const key = (each: Mismatch): string => `${each.source.id} ${each.other.id}`;
    const known = new Set(NetTypes.of(before).mismatches().map(key));
    const made = NetTypes.of(after)
      .mismatches()
      .find((each) => !known.has(key(each)));
    if (made === undefined) {
      return undefined;
    }
    const { source, other } = made;
    const resize = after.catalog.data.wireTypes.of(source.wireType)?.resize;
    const part = (source.width > other.width ? resize?.wider : resize?.narrower)?.[0];
    const title = part === undefined ? undefined : after.catalog.part(part)?.title;
    const said = (member: Member): string =>
      `\`${member.id}\` is ${String(member.width)} ${member.width === 1 ? "bit" : "bits"} wide`;
    const way = title === undefined ? "" : `; put ${title} between them`;
    return `${said(source)} and ${said(other)}: a wire cannot join them${way}.`;
  }

  /** `sheet` with the names the author chose taken away: one name on two types is flagged, never refused. */
  private static drawn(sheet: Sheet): Sheet {
    const supplies = new Set(sheet.catalog.data.supplies.map((supply) => supply.label));
    const labels = sheet.design.labels.filter((label) => supplies.has(label.name));
    return new Sheet({ ...sheet.design, labels }, sheet.catalog);
  }

  /** What tells a clash from another. */
  private static pair(clash: Clash): string {
    return `${clash.stranger.id} ${clash.holder.id}`;
  }

  /** The sentence of a clash. */
  private static said(sheet: Sheet, clash: Clash): string {
    const first = Joining.described(sheet, clash.stranger);
    const second = Joining.described(sheet, clash.holder);
    return `${first} and ${second}: a wire cannot join them${Joining.wayOut(sheet, clash)}.`;
  }

  /** What `member` is, such as `` `U1.y` is a digital output ``. */
  private static described(sheet: Sheet, member: Member): string {
    const type = sheet.catalog.data.wireTypes.of(member.wireType);
    const title = type?.title.toLowerCase() ?? "";
    if (member.mark) {
      return `${member.id} is ${title}`;
    }
    if (type?.drivers !== "one") {
      return `\`${member.id}\` is ${title}`;
    }
    const article = "aeiou".includes(title.charAt(0)) ? "an" : "a";
    return `\`${member.id}\` is ${article} ${title} ${member.drives ? "output" : "input"}`;
  }

  /** What would join the two: a converter, or for a mark the part that holds a level, or its own removal. */
  private static wayOut(sheet: Sheet, clash: Clash): string {
    const { wireTypes } = sheet.catalog.data;
    const { stranger, holder } = clash;
    const own = wireTypes.of(stranger.wireType);
    const title = (part: string | undefined): string | undefined =>
      part === undefined ? undefined : sheet.catalog.part(part)?.title;
    const constant = title(own?.constant);
    if (holder.mark && constant !== undefined) {
      const mark = holder.id === "a ground symbol" ? "ground symbol" : "supply";
      return clash.driven ? `; take the ${mark} away` : `; to hold it at a level use ${constant}`;
    }
    const [first, second] = WireTypes.leading(stranger, holder, (member) => wireTypes.of(member.wireType));
    const pair = wireTypes.of(first.wireType)?.converters[second.wireType];
    const converter = title((first.drives ? pair?.from : pair?.to)?.[0]);
    return converter === undefined ? "" : `; put ${converter} between them`;
  }
}
