import { useContext, type ComponentProps } from "react";
import { createPortal } from "react-dom";

import { useCard } from "../../hooks/useCard";
import { ExportPlace } from "../../hooks/useExportPlace";
import { useView } from "../../hooks/useStudio";
import { Results } from "../../model/Results";
import { States } from "../../model/State";
import { ExportMenu } from "../measure/ExportMenu";

/** The way out of a plot, which stands in the tools row while this is the plot in view. */
export function ExportOfView(props: ComponentProps<typeof ExportMenu>) {
  const card = useCard();
  const place = useContext(ExportPlace);
  const current = useView((state) => Results.plot(States.active(state))?.id);
  return place === null || current !== card ? null : createPortal(<ExportMenu {...props} />, place);
}
