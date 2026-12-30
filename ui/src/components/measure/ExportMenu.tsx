import { Check, Download } from "lucide-react";
import { useState } from "react";

import { useDismiss } from "../../hooks/useDismiss";
import { useOpening } from "../../hooks/useOpening";
import { useStudio } from "../../hooks/useStudio";
import { useSubjects } from "../../hooks/useSubjects";
import { Exporting } from "../../model/Exporting";
import { PlotLayout } from "../../model/PlotLayout";
import type { PlotState } from "../../model/Plot";
import type { ResultSummary } from "../../model/ResultAnswers";
import { VectorPainter, type Scene } from "../../plot/VectorPainter";

/** Taking the plot out: a picture in light colours or as shown, and the numbers in view or all of them. */
export function ExportMenu(props: {
  summary: ResultSummary;
  plot: PlotState;
  directory: string;
  /** The plot it takes, as the hint names it. */
  of: string;
  /** The picture of the plot in light colours or as shown; none for a table. */
  scene?: (light: boolean) => Scene | undefined;
}) {
  const studio = useStudio();
  const subjects = useSubjects();
  const { summary, plot, scene } = props;
  const [open, setOpen] = useState(false);
  const [light, setLight] = useState(true);
  const { panel, style } = useOpening(open);
  const held = useDismiss<HTMLDivElement>(open, () => {
    setOpen(false);
  });
  const picture = (kind: "png" | "svg") => {
    const made = scene?.(light);
    if (made === undefined) {
      return;
    }
    const file = `${summary.analysis}.${kind}`;
    void studio.projects.attempt(async () => {
      const content =
        kind === "png" ? await VectorPainter.png(made) : new Blob([VectorPainter.svg(made)], { type: "image/svg+xml" });
      await studio.exporting.file(file, content);
    });
  };
  const numbers = (visible: boolean) => {
    const columns = Exporting.columns(plot, summary, subjects);
    const shown = PlotLayout.across(plot, summary);
    const range = visible && plot.x !== undefined ? ([shown.from, shown.to] as const) : undefined;
    void studio.exporting.curves(props.directory, summary, columns, range, visible);
  };
  return (
    <div className="export" ref={held}>
      <button
        type="button"
        className="tool"
        aria-expanded={open}
        title={`Export ${props.of}`}
        onClick={() => {
          setOpen(!open);
        }}
      >
        <Download size={14} />
        Export
      </button>
      {open ? (
        <div className="popover menu" ref={panel} style={style}>
          <ul role="menu" aria-label="Export">
            {scene === undefined ? null : (
              <>
                <li role="none">
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={light}
                    onClick={() => {
                      setLight(!light);
                    }}
                  >
                    Light colours
                    {light ? <Check size={14} /> : null}
                  </button>
                </li>
                <li role="none">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpen(false);
                      picture("png");
                    }}
                  >
                    Picture (PNG)
                  </button>
                </li>
                <li role="none">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpen(false);
                      picture("svg");
                    }}
                  >
                    Drawing (SVG)
                  </button>
                </li>
              </>
            )}
            <li role="none">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  numbers(true);
                }}
              >
                Numbers in view (CSV)
              </button>
            </li>
            <li role="none">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  numbers(false);
                }}
              >
                All numbers (CSV)
              </button>
            </li>
          </ul>
        </div>
      ) : null}
    </div>
  );
}
