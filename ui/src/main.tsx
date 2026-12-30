import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/space-grotesk/600.css";
import "@fontsource/space-grotesk/700.css";
import { Sessions } from "./model/Session";
import { Shelves } from "./model/Shelf";
import "./theme.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { Shells } from "./backend/Shells";
import { App } from "./components/App";
import { StudioContext } from "./hooks/useStudio";
import { VALUES_SHOWN } from "./model/SheetValues";
import { THEMES } from "./model/State";
import { Studio } from "./model/Studio";

const remembered = window.localStorage.getItem("volterine-theme");
const theme = THEMES.find((each) => each === remembered) ?? "system";
const parent = window.localStorage.getItem("volterine-parent") ?? undefined;
const shelf = Shelves.read(window.localStorage.getItem("volterine-shelf"));
const studio = new Studio(Shells.current(), theme, parent, shelf);
studio.projects.recall(Sessions.read(window.localStorage.getItem("volterine-session")));
const shown = window.localStorage.getItem("volterine-values");
studio.store.set({ values: VALUES_SHOWN.find((each) => each === shown) ?? "off" });
const root = document.getElementById("root");
if (root !== null) {
  createRoot(root).render(
    <StrictMode>
      <StudioContext value={studio}>
        <App />
      </StudioContext>
    </StrictMode>,
  );
}
