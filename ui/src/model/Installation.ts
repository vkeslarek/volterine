/** What is installed and kept on the machine, as the Settings and About dialogs say it. */

import type { Backend } from "./Backend";
import type { Json } from "./Json";

/** One folder, its size in words. */
export interface FolderLine {
  readonly name: string;
  readonly path: string;
  readonly size: string;
}

/** The About dialog's lines and the page of the releases. */
export interface AboutText {
  readonly lines: readonly (readonly [string, string])[];
  readonly releases: string;
  /** The simulator built in, in words. */
  readonly simulator: string;
}

/** Whether the card of the first start is shown, and whether there is an entry to remove. */
export interface MenuState {
  readonly offer: boolean;
  readonly present: boolean;
}

/** Whether the compiler can be chosen, and why the machine's cannot when it cannot. */
export interface Choosable {
  readonly packaged: boolean;
  readonly refusal: string | undefined;
}

/** The units of a size, each a thousand of the one before. */
const UNITS = ["B", "kB", "MB", "GB"];

/** Asks the core about the installation. */
export class Installation {
  /** The core. */
  private readonly backend: Backend;

  /** The installation `backend` runs in. */
  public constructor(backend: Backend) {
    this.backend = backend;
  }

  /** `bytes` in the largest unit that leaves a number of one or more. */
  public static size(bytes: number): string {
    let value = bytes;
    let unit = 0;
    while (value >= 1000 && unit < UNITS.length - 1) {
      value /= 1000;
      unit += 1;
    }
    return `${value.toFixed(unit === 0 ? 0 : 1)} ${UNITS[unit] ?? ""}`;
  }

  /** What is said of the simulator, which is part of the program. */
  public static simulator(answer: Json): string {
    return `Piperine ${answer.field("simulator").text()}, built in`;
  }

  /** The lines of About from the core's answer. */
  public static aboutLines(answer: Json): AboutText["lines"] {
    const compiler = answer.field("compiler").optional((each) => each.text());
    return [
      ["Volterine", answer.field("version").text()],
      ["Simulator", `${Installation.simulator(answer)} (${answer.field("piperine").text().slice(0, 12)})`],
      ["Rust compiler", compiler ?? "none found"],
    ];
  }

  /** The folders of the core's answer. */
  public static folderLines(answer: Json): FolderLine[] {
    return answer.list((folder) => ({
      name: folder.field("name").text(),
      path: folder.field("path").text(),
      size: Installation.size(folder.field("bytes").number()),
    }));
  }

  /** What there is of the applications menu. */
  public async menu(): Promise<MenuState> {
    const answer = await this.backend.call("menu", {});
    return { offer: answer.field("offer").boolean(), present: answer.field("present").boolean() };
  }

  /** Answers the card of the first start, or takes the entry away; the menu as it is then. */
  public async setMenu(command: "add_to_menu" | "decline_menu" | "remove_from_menu"): Promise<MenuState> {
    await this.backend.call(command, {});
    return this.menu();
  }

  /** Whether this program carries a compiler, and whether the machine's can take its place. */
  public async compilers(): Promise<Choosable> {
    const answer = await this.backend.call("compilers", {});
    const refusal = answer.field("refusal").optional((said) => said.text());
    return { packaged: answer.field("packaged").boolean(), refusal };
  }

  /** What About says. */
  public async about(): Promise<AboutText> {
    const answer = await this.backend.call("about", {});
    const lines = Installation.aboutLines(answer);
    const simulator = Installation.simulator(answer);
    return { lines, releases: answer.field("releases").text(), simulator };
  }

  /** The folders and their sizes. */
  public async folders(): Promise<FolderLine[]> {
    return Installation.folderLines(await this.backend.call("folders", {}));
  }

  /** Removes the compiled circuits; the folders as they are then. */
  public async emptyCache(): Promise<FolderLine[]> {
    await this.backend.call("empty_cache", {});
    return this.folders();
  }

  /** Has the system's browser open the page of the releases. */
  public async openReleases(): Promise<void> {
    await this.backend.call("open_releases", {});
  }
}
