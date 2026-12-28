/** What the pointer does on the sheet. */

import type { Point } from "./Geometry";
import type { Fragment } from "./Clipboard";
import type { Supply } from "./Catalog";
import type { Offered } from "./Offered";
import type { Tie } from "./Tying";

/** The tool in hand. */
export type Tool =
  | { readonly kind: "select" }
  | {
      readonly kind: "place";
      readonly part: string;
      readonly turn: number;
      readonly mirror: boolean;
      /** The wire in hand when the part was chosen: it ends on the part. */
      readonly tie?: Tie | undefined;
    }
  | {
      readonly kind: "wire";
      readonly from?: Point;
      readonly swapped: boolean;
      readonly once?: boolean;
      /** Whether this wire has laid a piece already, so that the rest is the same step to undo. */
      readonly laid?: boolean;
      /** The converter shown where the wire was ended. */
      readonly offer?: Offered | undefined;
    }
  | { readonly kind: "ground" }
  | { readonly kind: "label" }
  | { readonly kind: "supply"; readonly supply: Supply }
  | { readonly kind: "probe" }
  | { readonly kind: "paste"; readonly fragment: Fragment };

/** The tools that carry no value. */
export const TOOLS = {
  select: { kind: "select" },
  wire: { kind: "wire", swapped: false },
  ground: { kind: "ground" },
  label: { kind: "label" },
  probe: { kind: "probe" },
} as const satisfies Record<string, Tool>;
