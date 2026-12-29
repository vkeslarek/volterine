/** What a plot needs from the world outside React: its size, the theme, the wheel and the columns of the core. */

import { useEffect, useMemo, useRef, useState, type RefObject } from "react";

import { Screen } from "../model/Screen";
import { States } from "../model/State";
import { WindowSpan } from "../model/WindowSpan";
import type { Frame } from "../model/PlotLayout";
import { PlotLayout } from "../model/PlotLayout";
import type { ResultSummary } from "../model/ResultAnswers";
import { Theme, type Inks } from "../plot/Inks";
import type { AxisScale } from "../plot/AxisScale";
import type { Point } from "../model/Geometry";
import type { Trace } from "../plot/Trace";
import type { Spread } from "../model/Peaks";
import { useCard } from "./useCard";
import { useLatest } from "./useLatest";
import { useStudio, useView } from "./useStudio";

/** The size of an element in CSS pixels, followed. */
export function useSize(element: RefObject<HTMLElement | null>): readonly [number, number] {
  const [size, setSize] = useState<readonly [number, number]>([0, 0]);
  useEffect(() => {
    const watched = element.current;
    if (watched === null) {
      return undefined;
    }
    const sizes = new ResizeObserver(() => {
      setSize([watched.clientWidth, watched.clientHeight]);
    });
    sizes.observe(watched);
    return () => {
      sizes.disconnect();
    };
  }, [element]);
  return size;
}

/** The colours under an element, read again when the theme or the system's colours change. */
export function useInks(element: RefObject<HTMLElement | null>): Inks | undefined {
  const theme = useView((state) => state.theme);
  const [inks, setInks] = useState<Inks | undefined>(undefined);
  useEffect(() => {
    const read = (): void => {
      if (element.current !== null) {
        setInks(Theme.inks(element.current));
      }
    };
    // The theme is put on the page by an effect of the window, which runs after this one.
    const frame = requestAnimationFrame(read);
    const system = window.matchMedia("(prefers-color-scheme: dark)");
    system.addEventListener("change", read);
    return () => {
      cancelAnimationFrame(frame);
      system.removeEventListener("change", read);
    };
  }, [element, theme]);
  return inks;
}

/** The wheel over an element, which React's handlers may not keep from scrolling. */
export function useWheel(
  element: RefObject<HTMLElement | null>,
  turn: (at: Point, factor: number, vertical: boolean) => void,
): void {
  const latest = useRef(turn);
  useEffect(() => {
    latest.current = turn;
  }, [turn]);
  useEffect(() => {
    const watched = element.current;
    if (watched === null) {
      return undefined;
    }
    const wheel = (event: WheelEvent): void => {
      event.preventDefault();
      const at = Screen.point({ clientX: event.clientX, clientY: event.clientY, currentTarget: watched });
      // Shift turns a wheel sideways in some systems: either way is read.
      const delta = event.deltaY === 0 ? event.deltaX : event.deltaY;
      latest.current(at, Screen.zoomFactorOf(delta, event.deltaMode), event.shiftKey);
    };
    watched.addEventListener("wheel", wheel, { passive: false });
    return () => {
      watched.removeEventListener("wheel", wheel);
    };
  }, [element]);
}

/** How long a view stands still, in milliseconds, before it is at rest. */
const REST = 200;

/**
 * The traces of the panes over the range `x`, by column. What was fetched before is drawn where it falls until the new
 * range comes; another run's traces are not.
 */
export function useTraces(
  summary: ResultSummary,
  frames: readonly Frame[],
  x: AxisScale,
  ratio: number,
): ReadonlyMap<number, Trace> {
  const studio = useStudio();
  const directory = useView((state) => States.active(state)?.directory ?? "");
  const pixels = Math.round((frames[0]?.box.width ?? 0) * ratio);
  const [held, setHeld] = useState<WindowSpan | undefined>(undefined);
  const wanted = pixels < 1 ? undefined : WindowSpan.next(held, x, pixels);
  if (wanted !== held) {
    setHeld(wanted);
  }
  // The columns of a wider window stand between those of the screen: at rest the view is asked for alone.
  useEffect(() => {
    if (wanted === undefined || wanted.only(x)) {
      return undefined;
    }
    const rest = setTimeout(() => {
      setHeld(WindowSpan.alone(x, pixels));
    }, REST);
    return () => {
      clearTimeout(rest);
    };
  }, [wanted, x, pixels]);
  const ask = useMemo(() => {
    if (wanted === undefined || directory === "") {
      return undefined;
    }
    return async () => ({
      run: summary.run,
      traces: await studio.results.window(directory, summary, frames, wanted, wanted.pixels),
    });
  }, [studio, directory, summary, frames, wanted]);
  const fetched = useLatest(ask);
  return useMemo(() => (fetched?.run === summary.run ? fetched.traces : new Map()), [fetched, summary.run]);
}

/**
 * Where the columns of the panes spend the scale, by column, over the whole run: asked when the run has ended and not
 * while it grows.
 */
export function useSpreads(
  summary: ResultSummary,
  frames: readonly Frame[],
  logarithmic: boolean,
): ReadonlyMap<number, Spread> {
  const studio = useStudio();
  const card = useCard();
  const directory = useView((state) => States.active(state)?.directory ?? "");
  // What columns are asked for, and nothing of where they are drawn: a resize asks nothing again.
  const columns = PlotLayout.columns(frames).join(" ");
  const [fetched, setFetched] = useState<{ run: string; spreads: ReadonlyMap<number, Spread> } | undefined>(undefined);
  useEffect(() => {
    if (columns === "" || directory === "" || summary.state === "running") {
      return undefined;
    }
    let wanted = true;
    const asked = columns.split(" ").map(Number);
    void studio.projects.attempt(async () => {
      const spreads = await studio.results.spreads(directory, summary, asked, logarithmic, card);
      if (wanted && spreads.size > 0) {
        setFetched({ run: summary.run, spreads });
      }
    });
    return () => {
      wanted = false;
    };
  }, [studio, directory, summary, columns, logarithmic, card]);
  return useMemo(
    () => (fetched?.run === summary.run && summary.state !== "running" ? fetched.spreads : new Map()),
    [fetched, summary.run, summary.state],
  );
}

/** The values of the columns of the panes at one place of the scale, by column; none without a place. */
export function useValues(
  summary: ResultSummary,
  frames: readonly Frame[],
  at: number | undefined,
): ReadonlyMap<number, number> {
  const studio = useStudio();
  const directory = useView((state) => States.active(state)?.directory ?? "");
  const ask = useMemo(() => {
    if (at === undefined || directory === "") {
      return undefined;
    }
    const columns = PlotLayout.columns(frames);
    return async () => {
      const values = await studio.results.values(directory, summary, columns, at);
      return {
        run: summary.run,
        values: new Map(columns.map((column, place) => [column, values[place] ?? Number.NaN])),
      };
    };
  }, [studio, directory, summary, frames, at]);
  const fetched = useLatest(ask);
  // What another run held is no value of this one.
  return fetched?.run === summary.run ? fetched.values : new Map();
}
