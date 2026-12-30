import { useAsked } from "../hooks/useAsked";
import { useStudio } from "../hooks/useStudio";

/** Asks once, at the first start of a packaged program, whether to put Volterine in the applications menu. */
export function MenuCard() {
  const studio = useStudio();
  const [menu, setMenu] = useAsked(() => studio.installation.menu());
  const answer = (command: "add_to_menu" | "decline_menu") =>
    void studio.projects.attempt(async () => {
      setMenu(await studio.installation.setMenu(command));
    });
  if (menu?.offer !== true) {
    return null;
  }
  return (
    <div className="menu-card">
      <p>Add Volterine to the applications menu?</p>
      <div className="actions">
        <button
          type="button"
          className="primary"
          onClick={() => {
            answer("add_to_menu");
          }}
        >
          Add to the menu
        </button>
        <button
          type="button"
          onClick={() => {
            answer("decline_menu");
          }}
        >
          Not now
        </button>
      </div>
    </div>
  );
}
