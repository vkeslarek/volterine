import { useEffect, useMemo, useRef, useState } from "react";

import { useCard, useChange } from "../../hooks/useCard";
import { useStudio } from "../../hooks/useStudio";
import { useSubjects } from "../../hooks/useSubjects";
import { useInks, useSize, useTraces, useValues } from "../../hooks/usePlot";
import { useLimits, useOffers } from "../../hooks/usePlotData";
import { Peaks } from "../../model/Peaks";
import { PlotViews } from "../../model/PlotViews";
import type { PlotState } from "../../model/Plot";
import { PlotLayout } from "../../model/PlotLayout";
import { RangeBar } from "../../model/RangeBar";
import type { ResultSummary } from "../../model/ResultAnswers";
import { AxisEditor, type EditedAxis } from "./AxisEditor";
import { CursorReadout } from "./CursorReadout";
import { PaneTools } from "./PaneTools";
import { PeaksNote } from "./PeaksNote";
import { PlotCanvas } from "./PlotCanvas";
import { useMeasured } from "../../hooks/useComputed";
import { Legend } from "../../model/Legend";
import { FastWords } from "../../model/FastWords";
import { OverlayMarks } from "../../model/Overlay";
import { Scenes } from "../../model/Scenes";
import { Theme } from "../../plot/Inks";
import { LetGoNote } from "./LetGoNote";
import { ExportOfView } from "./ExportOfView";
import { ExpressionAdder } from "../measure/ExpressionAdder";
import { PlotLegend } from "./PlotLegend";
import { PlotSurface } from "./PlotSurface";
import { RunBar } from "./RunBar";
import { AxisTools } from "./AxisTools";
import { EmptyPanes } from "./EmptyPanes";

/** One plot: its legend, the drawing with its pointer, and what the cursors read. */
export function PlotView(props: {
  summary: ResultSummary;
  plot: PlotState;
  directory: string;
  lacking: ReadonlyMap<string, string>;
}) {
  const studio = useStudio();
  const card = useCard();
  const change = useChange();
  const { summary, plot } = props;
  const { curves, wrapped } = plot;
  const holder = useRef<HTMLDivElement>(null);
  const subjects = useSubjects();
  const [width, height] = useSize(holder);
  const inks = useInks(holder);
  const ratio = window.devicePixelRatio;
  const frames = useMemo(
    () => PlotLayout.frames({ curves, wrapped }, summary, width, height, subjects),
    [curves, wrapped, summary, width, height, subjects],
  );
  const offered = useOffers(summary, plot, frames);
  const { units, drawn } = offered;
  const { logarithmicX } = drawn;
  const followed = useMemo(() => PlotLayout.followed(plot, summary), [plot, summary]);
  const range = followed ?? drawn.x;
  const x = useMemo(() => PlotLayout.across({ x: range, logarithmicX }, summary), [range, logarithmicX, summary]);
  const traces = useTraces(summary, frames, x, ratio);
  const { y, logarithmicY } = drawn;
  const panes = useMemo(() => {
    const ranges = { x: range, logarithmicX, y, logarithmicY };
    return PlotLayout.panes(ranges, summary, frames, traces, inks?.colours ?? [], inks?.level);
  }, [range, logarithmicX, y, logarithmicY, summary, frames, traces, inks]);
  const picture = useMemo(
    () => (inks === undefined ? undefined : PlotLayout.picture(panes, [width, height], ratio, inks.ink, summary.fast)),
    [panes, width, height, ratio, inks, summary.fast],
  );
  const whole = useMemo(() => PlotLayout.across({ x: undefined, logarithmicX }, summary), [logarithmicX, summary]);
  const small = useTraces(summary, frames, whole, ratio);
  const data = useLimits(summary, frames, small, offered, plot.logarithmicY, x.logarithmic);
  const sides = useMemo(() => PlotLayout.sides(frames), [frames]);
  const axes = useMemo(() => PlotLayout.axes(frames), [frames]);
  const box = frames.at(-1)?.box;
  const last = panes.at(-1);
  const curvesInSmall = useMemo(
    () => RangeBar.curves(frames[0], small, offered.spreads, whole, box?.width ?? 0),
    [frames, small, offered.spreads, whole, box],
  );
  const atA = useValues(summary, frames, plot.a?.at);
  const atB = useValues(summary, frames, plot.b?.at);
  const [edited, setEdited] = useState<EditedAxis | undefined>(undefined);
  const measured = useMeasured(summary, plot);
  const scene = (light: boolean) => {
    const element = holder.current;
    if (element === null) {
      return undefined;
    }
    const { ink, colours, surface, level } = Theme.inks(element, light);
    const drawing = PlotLayout.panes({ ...drawn, x: range }, summary, frames, traces, colours, level);
    return Scenes.of({
      picture: PlotLayout.picture(drawing, [width, height], ratio, ink, summary.fast),
      surface,
      colours,
      legend: Legend.entries(plot.curves, summary.signals, subjects, props.lacking),
      sides,
      marks: OverlayMarks.of(plot, frames, drawing, atA, atB),
      notes: Scenes.notes(plot, measured, subjects, summary.fast),
    });
  };
  useEffect(() => {
    studio.hover.seeing(card, { frames, panes, data, analysis: summary.analysis, plot });
  }, [studio, card, frames, panes, data, summary.analysis, plot]);
  useEffect(
    () => () => {
      studio.hover.gone(card);
    },
    [studio, card],
  );
  return (
    <div className="plot-column">
      <div className="plot-head drawn">
        <PlotLegend summary={summary} plot={plot} lacking={props.lacking} sides={sides} axes={axes} />
        <ExpressionAdder summary={summary} />
        <LetGoNote plot={plot} />
        <PeaksNote hiding={Peaks.hiding(plot, panes, units)} />
        <ExportOfView
          summary={summary}
          plot={followed === undefined ? plot : { ...plot, x: followed }}
          directory={props.directory}
          scene={scene}
        />
        {summary.fast !== undefined && picture?.panes.some((pane) => pane.curves.some((curve) => curve.marked)) ? (
          <span className="hint fast-past">{FastWords.past(summary.fast)}</span>
        ) : null}
      </div>
      <div className="plot-row">
        <div className="plot-stack">
          <div className="plot-area" ref={holder} style={{ minHeight: PlotLayout.needed(frames) }}>
            <PlotCanvas picture={picture} />
            <PlotSurface
              summary={summary}
              plot={plot}
              frames={frames}
              panes={panes}
              atA={atA}
              atB={atB}
              edit={setEdited}
              data={data}
            />
            <PaneTools panes={panes} data={data} />
            <EmptyPanes panes={panes} places={PlotViews.emptied(plot, panes)} />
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
          {box === undefined || last === undefined ? null : (
            <div className="run-row">
              <AxisTools view={last} side="x" name={summary.scale?.name ?? "x"} data={data} place={{ left: 2 }} />
              <RunBar left={box.left} width={box.width} x={x} whole={whole} curves={curvesInSmall} data={data} />
              {summary.state === "running" && plot.x !== undefined && followed === undefined ? (
                <button
                  type="button"
                  className="tool follow"
                  title="Keep the width of the window and let its end go with the run"
                  onClick={() => {
                    change((current) => ({ ...current, follow: current.x }));
                  }}
                >
                  Follow
                </button>
              ) : null}
            </div>
          )}
        </div>
        <CursorReadout summary={summary} plot={plot} frames={frames} atA={atA} atB={atB} />
      </div>
    </div>
  );
}
