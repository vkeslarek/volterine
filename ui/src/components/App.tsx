import {
  useAnalysis,
  useKeyboard,
  useParentFolder,
  useSession,
  useShelf,
  usePointerOutside,
  useStartUp,
  useTheme,
  useValuesMemory,
} from "../hooks/useOutside";
import { CrashLine } from "./CrashLine";
import { useView } from "../hooks/useStudio";
import { Results } from "../model/Results";
import { Dialogs } from "./Dialogs";
import { Palette } from "./Palette";
import { Properties } from "./Properties";
import { ResultsArea } from "./results/ResultsArea";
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
  useValuesMemory();
  useParentFolder();
  useShelf();
  useSession();
  usePointerOutside();
  const full = useView((state) => state.results.full && Results.visible(state));
  return (
    <div className={full ? "app full" : "app"}>
      <TopBar />
      <Palette />
      <main className="centre">
        <Tabs />
        <SheetView />
      </main>
      <Properties />
      <ResultsArea />
      <StatusBar />
      <Dialogs />
      <CrashLine />
    </div>
  );
}
