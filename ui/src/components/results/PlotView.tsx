import { useEffect, useMemo, useRef, useState } from "react";

import { useStudio } from "../../hooks/useStudio";
import { useSubjects } from "../../hooks/useSubjects";
import { useInks, useSize, useTraces, useValues } from "../../hooks/usePlot";
import type { PlotState } from "../../model/Plot";
import { PlotLayout } from "../../model/PlotLayout";
import type { ResultSummary } from "../../model/ResultAnswers";
import { AxisEditor, type EditedAxis } from "./AxisEditor";
import { CursorReadout } from "./CursorReadout";
import { PlotCanvas } from "./PlotCanvas";
import { PlotLegend } from "./PlotLegend";
import { PlotSurface } from "./PlotSurface";

/** One plot: its legend, the drawing with its pointer, and what the cursors read. */
export function PlotView(props: { summary: ResultSummary; plot: PlotState }) {
  const studio = useStudio();
  const { summary, plot } = props;
  const { curves, wrapped, x: range, logarithmicX } = plot;
  const holder = useRef<HTMLDivElement>(null);
  const subjects = useSubjects();
  const [width, height] = useSize(holder);
  const inks = useInks(holder);
  const ratio = window.devicePixelRatio;
  const frames = useMemo(
    () => PlotLayout.frames({ curves, wrapped }, summary, width, height, subjects),
    [curves, wrapped, summary, width, height, subjects],
  );
  const x = useMemo(() => PlotLayout.across({ x: range, logarithmicX }, summary), [range, logarithmicX, summary]);
  const traces = useTraces(summary, frames, x, ratio);
  const panes = useMemo(
    () => PlotLayout.panes(plot, summary, frames, traces, inks?.colours ?? []),
    [plot, summary, frames, traces, inks],
  );
  const picture = useMemo(
    () => (inks === undefined ? undefined : PlotLayout.picture(panes, [width, height], ratio, inks.ink)),
    [panes, width, height, ratio, inks],
  );
  const atA = useValues(summary, frames, plot.a?.at);
  const atB = useValues(summary, frames, plot.b?.at);
  const [edited, setEdited] = useState<EditedAxis | undefined>(undefined);
  useEffect(() => {
    studio.hover.seeing({ frames, panes });
  }, [studio, frames, panes]);
  return (
    <div className="plot-column">
      <PlotLegend summary={summary} plot={plot} />
      <div className="plot-row">
        <div className="plot-area" ref={holder}>
          <PlotCanvas picture={picture} />
          <PlotSurface
            summary={summary}
            plot={plot}
            frames={frames}
            panes={panes}
            atA={atA}
            atB={atB}
            edit={setEdited}
          />
          {edited === undefined ? null : (
            <AxisEditor
              key={`${String(edited.pane)} ${edited.side}`}
              edited={edited}
              panes={panes}
              close={() => {
                setEdited(undefined);
              }}
            />
          )}
        </div>
        <CursorReadout summary={summary} plot={plot} frames={frames} atA={atA} atB={atB} />
      </div>
      <p className="hint plot-hint">
        Wheel zooms, with Shift in y · drag a box · Ctrl or middle drag pans · A B cursors · M marks · F fits ·
        double-click an axis to type it
      </p>
    </div>
  );
}
