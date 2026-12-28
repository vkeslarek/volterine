import {
  useAnalysis,
  useKeyboard,
  useParentFolder,
  usePointerOutside,
  useStartUp,
  useTheme,
} from "../hooks/useOutside";
import { Dialogs } from "./Dialogs";
import { Palette } from "./Palette";
import { Properties } from "./Properties";
import { SheetView } from "./SheetView";
import { StatusBar } from "./StatusBar";
import { Tabs } from "./Tabs";
import { TopBar } from "./TopBar";

/** The window. */
export function App() {
  useStartUp();
  useKeyboard();
  useAnalysis();
  useTheme();
  useParentFolder();
  usePointerOutside();
  return (
    <div className="app">
      <TopBar />
      <Palette />
      <main className="centre">
        <Tabs />
        <SheetView />
      </main>
      <Properties />
      <StatusBar />
      <Dialogs />
    </div>
  );
}
