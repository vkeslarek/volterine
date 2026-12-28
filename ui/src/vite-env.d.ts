/// <reference types="vite/client" />

import "react";

declare module "react" {
  /** The properties of style, with the ones the theme reads. */
  interface CSSProperties {
    /** Pixels of one grid step on the sheet, so that strokes keep a least width. */
    "--scale"?: number;
  }
}
