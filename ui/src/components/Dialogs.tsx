import { useView } from "../hooks/useStudio";
import { CloseDialog } from "./CloseDialog";
import { NewDialog } from "./NewDialog";
import { OpenDialog } from "./OpenDialog";
import { ReplaceBoardDialog } from "./ReplaceBoardDialog";
import { RunDialog } from "./RunDialog";

/** The dialog that is open, if one is. */
export function Dialogs() {
  const dialog = useView((state) => state.dialog);
  switch (dialog.kind) {
    case "none":
      return null;
    case "new":
      return <NewDialog />;
    case "open":
      return <OpenDialog />;
    case "run":
      return <RunDialog />;
    case "close":
      return <CloseDialog directory={dialog.directory} />;
    case "replace-board":
      return <ReplaceBoardDialog directory={dialog.directory} />;
  }
}
