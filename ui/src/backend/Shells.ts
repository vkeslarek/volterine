/** The two ways to the core: the desktop shell, and the local server a browser talks to. */

import { invoke, isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { confirm, open } from "@tauri-apps/plugin-dialog";

import type { Backend } from "../model/Backend";
import { Json } from "../model/Json";

/** The desktop shell. */
export class DesktopBackend implements Backend {
  /** The system's folder chooser. */
  public readonly chooseFolder = async (title: string): Promise<string | undefined> => {
    const chosen = await open({ directory: true, multiple: false, title });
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

  /** Asks before the window closes with work not saved. */
  public guardClosing(unsaved: () => boolean): () => void {
    const listening = getCurrentWindow().onCloseRequested(async (event) => {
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
    const response = await fetch("/call", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Volterine-Token": this.token },
      body: JSON.stringify({ name, arguments: commandArguments }),
    });
    const answer = new Json(await response.json());
    if (!response.ok) {
      throw new Error(answer.field("error").text());
    }
    return answer;
  }

  /** Lets the browser ask before the page is left with work not saved. */
  public guardClosing(unsaved: () => boolean): () => void {
    const listener = (event: BeforeUnloadEvent): void => {
      if (unsaved()) {
        event.preventDefault();
      }
    };
    window.addEventListener("beforeunload", listener);
    return () => {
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
