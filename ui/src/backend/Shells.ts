/** The two ways to the core: the desktop shell, and the local server a browser talks to. */

import { invoke, isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { confirm, open, save } from "@tauri-apps/plugin-dialog";

import type { Backend } from "../model/Backend";
import { Json } from "../model/Json";

/** The desktop shell. */
export class DesktopBackend implements Backend {
  /** The system's folder chooser. */
  public readonly chooseFolder = async (title: string): Promise<string | undefined> => {
    const chosen = await open({ directory: true, multiple: false, title });
    return chosen ?? undefined;
  };

  /** The system's chooser of a file to write. */
  public readonly chooseFile = async (name: string): Promise<string | undefined> => {
    const chosen = await save({ defaultPath: name });
    return chosen ?? undefined;
  };

  /** Carries out a command in the shell. */
  public async call(name: string, commandArguments: Readonly<Record<string, unknown>>): Promise<Json> {
    try {
      return new Json(await invoke("call", { name, arguments: commandArguments }));
    } catch (error) {
      throw new Error(String(error), { cause: error });
    }
  }

  /** Carries out a command whose answer is numbers. */
  public async bytes(name: string, commandArguments: Readonly<Record<string, unknown>>): Promise<Float64Array> {
    try {
      const answer: unknown = await invoke("bytes", { name, arguments: commandArguments });
      if (!(answer instanceof ArrayBuffer)) {
        throw new Error(`\`${name}\` answered no numbers`);
      }
      return new Float64Array(answer);
    } catch (error) {
      throw new Error(String(error), { cause: error });
    }
  }

  /** Asks before the window closes with work not saved. */
  public guardClosing(unsaved: () => boolean, settled: () => Promise<void>): () => void {
    const listening = getCurrentWindow().onCloseRequested(async (event) => {
      await settled();
      if (unsaved() && !(await confirm("There are changes that are not saved. Close anyway?", { kind: "warning" }))) {
        event.preventDefault();
      }
    });
    return () => {
      void listening.then((stop) => {
        stop();
      });
    };
  }
}

/** The local server, reached with the token of the address it printed. */
export class BrowserBackend implements Backend {
  /** There is no chooser: the application lists folders itself. */
  public readonly chooseFolder = undefined;
  /** The token. */
  private readonly token: string;

  /** A backend that sends `token`. */
  public constructor(token: string) {
    this.token = token;
  }

  /** The token of the page's address; it is kept for reloads of this tab and taken out of the address bar. */
  public static fromPage(): BrowserBackend {
    const given = window.location.hash.slice(1);
    if (given !== "") {
      window.sessionStorage.setItem("volterine-token", given);
      window.history.replaceState(null, "", window.location.pathname);
    }
    return new BrowserBackend(window.sessionStorage.getItem("volterine-token") ?? "");
  }

  /** Posts a command. */
  public async call(name: string, commandArguments: Readonly<Record<string, unknown>>): Promise<Json> {
    const response = await this.post("/call", name, commandArguments);
    return new Json(await response.json());
  }

  /** Posts a command whose answer is numbers. */
  public async bytes(name: string, commandArguments: Readonly<Record<string, unknown>>): Promise<Float64Array> {
    const response = await this.post("/bytes", name, commandArguments);
    return new Float64Array(await response.arrayBuffer());
  }

  /** Posts a command to `path`; a refusal is thrown with its message. */
  private async post(
    path: string,
    name: string,
    commandArguments: Readonly<Record<string, unknown>>,
  ): Promise<Response> {
    const response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Volterine-Token": this.token },
      body: JSON.stringify({ name, arguments: commandArguments }),
      // What is looked at is written as the page is left.
      keepalive: name === "save_board",
    });
    if (!response.ok) {
      throw new Error(new Json(await response.json()).field("error").text());
    }
    return response;
  }

  /** Lets the browser ask before the page is left with work not saved. */
  public guardClosing(unsaved: () => boolean, settled: () => Promise<void>): () => void {
    const listener = (event: BeforeUnloadEvent): void => {
      if (unsaved()) {
        event.preventDefault();
      }
    };
    // A page that goes asks for what has to be written as it leaves.
    const leaving = (): void => void settled();
    window.addEventListener("beforeunload", listener);
    window.addEventListener("pagehide", leaving);
    return () => {
      window.removeEventListener("pagehide", leaving);
      window.removeEventListener("beforeunload", listener);
    };
  }
}

/** The shell this page runs in. */
export class Shells {
  /** The backend of this page. */
  public static current(): Backend {
    return isTauri() ? new DesktopBackend() : BrowserBackend.fromPage();
  }
}
