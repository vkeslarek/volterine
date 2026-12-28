// The numbered parts: each placed or pasted one takes the lowest number free among those of its kind.

import { describe, expect, it } from "vitest";

import { Catalog } from "../../src/model/Catalog";
import { Fragment } from "../../src/model/Clipboard";
import { DesignReader, type Design } from "../../src/model/Design";
import { Keys } from "../../src/model/Keys";
import { Sheet } from "../../src/model/Sheet";
import { Bench } from "./support";

/** What these tests draw on: the bench's catalog with its two-terminal part numbered by `number`. */
class Numbered {
  public static catalog(): Catalog {
    const { data } = Bench.catalog();
    const parts = data.parts.map((part) => (part.id === "two" ? { ...part, numbered: "number" } : part));
    return new Catalog({ ...data, parts });
  }

  /** `design` with the numbered part laid at `x`. */
  public static laid(catalog: Catalog, design: Design, x: number): Design {
    const part = catalog.part("two") ?? Bench.part("two");
    const edited = new Sheet(design, catalog).place(part, [x, 0], { turn: 0, mirror: false });
    return edited?.design ?? design;
  }

  /** The number of each part, in the order placed. */
  public static numbers(design: Design): (string | undefined)[] {
    return design.components.map((each) => each.params["number"]);
  }
}

describe("numbered parts", () => {
  it("are numbered in the order placed, and a freed number is given again", () => {
    const catalog = Numbered.catalog();
    const three = Numbered.laid(
      catalog,
      Numbered.laid(catalog, Numbered.laid(catalog, DesignReader.empty(), 0), 10),
      20,
    );
    expect(Numbered.numbers(three)).toEqual(["1", "2", "3"]);
    const without = { ...three, components: three.components.filter((each) => each.params["number"] !== "2") };
    expect(Numbered.numbers(Numbered.laid(catalog, without, 30))).toEqual(["1", "3", "2"]);
  });

  it("take new numbers when pasted", () => {
    const catalog = Numbered.catalog();
    const sheet = new Sheet(Numbered.laid(catalog, Numbered.laid(catalog, DesignReader.empty(), 0), 10), catalog);
    const keys = sheet.design.components.map((each) => Keys.component(each));
    const copied = Fragment.copy(sheet, new Set(keys));
    expect(copied).toBeDefined();
    if (copied !== undefined) {
      expect(Numbered.numbers(copied.paste(sheet, [0, 20]).design)).toEqual(["1", "2", "3", "4"]);
    }
  });

  it("leave a part that is not numbered alone", () => {
    const one = Numbered.laid(Bench.catalog(), DesignReader.empty(), 0);
    expect(Numbered.numbers(one)).toEqual([undefined]);
  });
});
