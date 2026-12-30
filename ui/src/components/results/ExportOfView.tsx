import { useContext, type ComponentProps } from "react";
import { createPortal } from "react-dom";

import { useCard } from "../../hooks/useCard";
import { ExportPlace } from "../../hooks/useExportPlace";
import { useView } from "../../hooks/useStudio";
import { Results } from "../../model/Results";
import { ANALYSIS_TITLES } from "../../model/RunWords";
import { States } from "../../model/State";
import { ExportMenu } from "../measure/ExportMenu";

/** The way out of a plot, which stands in the tools row while this is the plot in view. */
export function ExportOfView(props: Omit<ComponentProps<typeof ExportMenu>, "of">) {
  const card = useCard();
  const place = useContext(ExportPlace);
  const current = useView((state) => Results.plot(States.active(state)));
  if (place === null || current?.id !== card) {
    return null;
  }
  const of = current.title === "" ? `the ${ANALYSIS_TITLES[current.analysis]} plot` : current.title;
  return createPortal(<ExportMenu {...props} of={of} />, place);
}
