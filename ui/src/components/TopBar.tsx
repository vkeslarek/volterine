import {
  CircleDot,
  FilePlus,
  FolderOpen,
  Info,
  Monitor,
  Moon,
  Play,
  Redo2,
  Save,
  Settings,
  Slash,
  Sun,
  Tag,
  Undo2,
} from "lucide-react";

import { useStudio, useView } from "../hooks/useStudio";
import { useTab } from "../hooks/useTab";
import { THEMES } from "../model/State";
import { TOOLS } from "../model/Tool";
import { BarButton } from "./BarButton";
import { ValuesSwitch } from "./ValuesSwitch";

/** The icon of each choice of colours. */
const THEME_ICONS = { system: Monitor, light: Sun, dark: Moon };

/** The bar of commands at the top. */
export function TopBar() {
  const studio = useStudio();
  const tab = useTab();
  const tool = useView((state) => state.tool.kind);
  const theme = useView((state) => state.theme);
  const closed = tab === undefined;
  const ThemeIcon = THEME_ICONS[theme];
  const next = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length] ?? "system";
  return (
    <header className="bar">
      <span className="brand">
        Volt<b>erine</b>
      </span>
      <BarButton
        icon={FilePlus}
        label="New"
        act={() => {
          studio.store.set({ dialog: { kind: "new" } });
        }}
      />
      <BarButton
        icon={FolderOpen}
        label="Open"
        act={() => {
          studio.store.set({ dialog: { kind: "open" } });
        }}
      />
      <BarButton icon={Save} label="Save" hint="Ctrl+S" off={closed} act={() => void studio.projects.save()} />
      <span className="divider" />
      <BarButton
        icon={Undo2}
        hint="Undo (Ctrl+Z)"
        off={tab?.history.canUndo() !== true}
        act={() => {
          studio.editing.undo();
        }}
      />
      <BarButton
        icon={Redo2}
        hint="Redo (Ctrl+Shift+Z)"
        off={tab?.history.canRedo() !== true}
        act={() => {
          studio.editing.redo();
        }}
      />
      <span className="divider" />
      <BarButton
        icon={Slash}
        label="Wire"
        hint="W"
        off={closed}
        on={tool === "wire"}
        act={() => {
          studio.pointing.hold(TOOLS.wire);
        }}
      />
      <BarButton
        icon={Tag}
        label="Label"
        hint="L"
        off={closed}
        on={tool === "label"}
        act={() => {
          studio.pointing.hold(TOOLS.label);
        }}
      />
      <BarButton
        icon={CircleDot}
        label="Probe"
        hint="P"
        off={closed}
        on={tool === "probe"}
        act={() => {
          studio.pointing.hold(TOOLS.probe);
        }}
      />
      <span className="divider" />
      <BarButton icon={Play} label="Run" primary off={closed} act={() => void studio.runner.open()} />
      <span className="divider" />
      <ValuesSwitch off={closed} />
      <span className="spring" />
      <BarButton
        icon={ThemeIcon}
        hint={`Colours: ${theme}`}
        act={() => {
          studio.store.set({ theme: next });
        }}
      />
      <BarButton
        icon={Settings}
        hint="Settings"
        act={() => {
          studio.store.set({ dialog: { kind: "settings" } });
        }}
      />
      <BarButton
        icon={Info}
        hint="About Volterine"
        act={() => {
          studio.store.set({ dialog: { kind: "about" } });
        }}
      />
    </header>
  );
}
