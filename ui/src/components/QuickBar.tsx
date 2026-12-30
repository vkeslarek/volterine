import { Copy, FlipHorizontal2, FlipVertical2, RotateCcw, RotateCw, Trash2 } from "lucide-react";

import { useStudio, useView } from "../hooks/useStudio";
import { Menu } from "../model/Menu";

/** The icon of each action. */
const ICONS = {
  turnBack: RotateCcw,
  turn: RotateCw,
  flipAcross: FlipHorizontal2,
  flipDown: FlipVertical2,
  duplicate: Copy,
  remove: Trash2,
};

/** Turning, flipping, duplicating and deleting, always at the same place. */
export function QuickBar() {
  const studio = useStudio();
  const state = useView((each) => each);
  return (
    <div className="quick-bar" role="toolbar" aria-label="Placement">
      {Menu.actions(studio, state).map((action) => {
        const Icon = ICONS[action.id];
        return (
          <button
            className="icon"
            key={action.id}
            type="button"
            title={`${action.label} (${action.key})`}
            aria-label={action.label}
            disabled={!action.enabled}
            onClick={action.act}
          >
            <Icon size={18} />
          </button>
        );
      })}
    </div>
  );
}
