/** The door to the core: named commands that answer JSON. */

import type { Json } from "./Json";

/** What a shell (desktop or browser) offers the front end. */
export interface Backend {
  /** Carries out the command `name`; a refusal rejects with its message. */
  call(name: string, commandArguments: Readonly<Record<string, unknown>>): Promise<Json>;
  /** Carries out the command `name` whose answer is numbers, little-endian and eight bytes each. */
  bytes(name: string, commandArguments: Readonly<Record<string, unknown>>): Promise<Float64Array>;
  /** The system's folder chooser; absent in a browser, where the application lists folders itself. */
  readonly chooseFolder: ((title: string) => Promise<string | undefined>) | undefined;
  /** Asks to be told before the window closes while `unsaved` answers true. */
  guardClosing(unsaved: () => boolean): () => void;
}
