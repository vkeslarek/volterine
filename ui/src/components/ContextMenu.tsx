import { useDismiss } from "../hooks/useDismiss";
import { useStudio, useView } from "../hooks/useStudio";
import { Menu } from "../model/Menu";

/** The menu of the right button, where it was pressed. */
export function ContextMenu() {
  const studio = useStudio();
  const state = useView((each) => each);
  const { menu } = state;
  const held = useDismiss<HTMLUListElement>(menu !== undefined, () => {
    studio.store.set({ menu: undefined });
  });
  if (menu === undefined) {
    return null;
  }
  const entries = Menu.entries(studio, state);
  const [left, top] = Menu.place(menu, state.area, entries);
  return (
    <ul className="menu" role="menu" style={{ left, top }} ref={held}>
      {entries.map((entry) => (
        <li key={entry.label} role="none" className={entry.ruled === true ? "ruled" : undefined}>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              studio.store.set({ menu: undefined });
              entry.act();
            }}
          >
            <span>{entry.label}</span>
            <kbd>{entry.key}</kbd>
          </button>
        </li>
      ))}
    </ul>
  );
}
