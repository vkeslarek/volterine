/** The effects that reach outside React: keys, timers, the theme and the window. */

import { useEffect } from "react";

import { Screen } from "../model/Screen";
import { Shelves } from "../model/Shelf";
import { States } from "../model/State";
import { SpeedRun } from "../plot/SpeedRun";
import { useStudio, useView } from "./useStudio";

/** Sends the window's keys to the editor. */
export function useKeyboard(): void {
  const studio = useStudio();
  useEffect(() => {
    const listen = (event: KeyboardEvent): void => {
      // `/` goes to the search of the palette, as in the editors a person knows.
      if (event.key === "/" && !Screen.isTyping(event) && studio.store.get().dialog.kind === "none") {
        event.preventDefault();
        document.querySelector<HTMLInputElement>(".palette .search input")?.focus();
        return;
      }
      const global = Screen.isGlobal(event);
      // Leaving the field hands over what was typed, so that it is saved too.
      if (global && document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      if ((global || !Screen.isTyping(event)) && studio.keyboard.press(Screen.stroke(event))) {
        event.preventDefault();
      }
    };
    window.addEventListener("keydown", listen);
    return () => {
      window.removeEventListener("keydown", listen);
    };
  }, [studio]);
}

/**
 * What the window hears of the pointer: where it goes, for the keys of a plot; a button that goes up anywhere leaves
 * nothing in the hand; and the web view's own menu, which may offer to reload over unsaved work, stays shut but in a
 * field of text.
 */
export function usePointerOutside(): void {
  const studio = useStudio();
  useEffect(() => {
    const release = (): void => {
      studio.pointing.release();
    };
    const moved = (event: PointerEvent): void => {
      studio.hover.moved([event.clientX, event.clientY]);
    };
    const menu = (event: MouseEvent): void => {
      if (!Screen.isTextField(event.target)) {
        event.preventDefault();
      }
    };
    window.addEventListener("pointermove", moved);
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    window.addEventListener("contextmenu", menu);
    return () => {
      window.removeEventListener("pointermove", moved);
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
      window.removeEventListener("contextmenu", menu);
    };
  }, [studio]);
}

/** Asks for the faults of the drawing in view a moment after it changes. */
export function useAnalysis(): void {
  const studio = useStudio();
  const design = useView((state) => States.active(state)?.design);
  const ready = useView((state) => state.catalog !== undefined);
  useEffect(() => {
    if (design === undefined || !ready) {
      return undefined;
    }
    const timer = setTimeout(() => {
      void studio.projects.analyze();
      void studio.results.refresh();
    }, 150);
    return () => {
      clearTimeout(timer);
    };
  }, [studio, design, ready]);
}

/** Reads the catalog, and guards the window against losing work. */
export function useStartUp(): void {
  const studio = useStudio();
  useEffect(() => {
    void studio.keeping.start().then(() => studio.projects.attempt(() => new SpeedRun(studio).run()));
    const unwatch = studio.recovery.watch();
    const unguard = studio.backend.guardClosing(
      () => studio.projects.unsaved(),
      async () => {
        studio.projects.keepViews();
        await Promise.all([studio.projects.settled(), studio.recovery.hand()]);
      },
    );
    return () => {
      unwatch();
      unguard();
    };
  }, [studio]);
}

/** Keeps the favourites and the parts last placed between windows. */
export function useShelf(): void {
  const shelf = useView((state) => state.shelf);
  useEffect(() => {
    window.localStorage.setItem("volterine-shelf", Shelves.written(shelf));
  }, [shelf]);
}

/** Keeps what is open, what was opened last and the colours between windows. */
export function useSession(): void {
  const studio = useStudio();
  const recent = useView((state) => state.recent);
  const open = useView((state) => state.tabs.map((tab) => tab.directory).join("\n"));
  const active = useView((state) => state.active);
  const theme = useView((state) => state.theme);
  const compiler = useView((state) => state.compiler);
  useEffect(() => {
    studio.keeping.keep({ recent, open: open === "" ? [] : open.split("\n"), active }, theme, compiler);
  }, [studio, recent, open, active, theme, compiler]);
}

/** Puts the chosen colours on the page. */
export function useTheme(): void {
  const theme = useView((state) => state.theme);
  useEffect(() => {
    document.documentElement.dataset["theme"] = theme;
  }, [theme]);
}

/** Remembers what the switch of values shows. */
export function useValuesMemory(): void {
  const values = useView((state) => state.values);
  useEffect(() => {
    window.localStorage.setItem("volterine-values", values);
  }, [values]);
}

/** Remembers where the last project was made. */
export function useParentFolder(): void {
  const parent = useView((state) => state.parent);
  useEffect(() => {
    window.localStorage.setItem("volterine-parent", parent);
  }, [parent]);
}
