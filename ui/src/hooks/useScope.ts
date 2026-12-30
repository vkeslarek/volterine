/** What a scope does with its result: the look at the screen as the rows come, and auto-set. */

import { useCallback, useEffect, useRef, useState } from "react";

import { Board, type Card } from "../model/Board";
import { Curves } from "../model/Curve";
import { Legend, type LegendEntry } from "../model/Legend";
import type { ResultSummary, Signal } from "../model/ResultAnswers";
import { Scope, type ScopeSettings, type Screen } from "../model/Scope";
import type { Trace } from "../plot/Trace";
import { useStudio } from "./useStudio";
import { useSubjects } from "./useSubjects";

/** One channel of a scope. */
export interface Channel {
  readonly key: string;
  readonly name: string;
  readonly signal: Signal;
  readonly colour: number;
}

/** A screen as fetched: its stretch and a trace for each channel. */
export interface Picture {
  readonly screen: Screen;
  readonly traces: readonly Trace[];
}

/** The channels of `card` that the result has. */
export function useChannels(summary: ResultSummary, card: Card): readonly Channel[] {
  const subjects = useSubjects();
  return Legend.each(card.curves, summary.signals, subjects).flatMap((entry: LegendEntry) => {
    const { curve, name, signal } = entry;
    return signal === undefined ? [] : [{ key: Curves.key(curve), name, signal, colour: curve.colour }];
  });
}

/** Changes what the scope `card` is set to. */
export function useScopeSet(card: Card): (change: (old: ScopeSettings) => ScopeSettings) => void {
  const studio = useStudio();
  const { id } = card;
  return useCallback(
    (change) => {
      studio.results.arrange((board) =>
        Board.changed(board, id, (old) => ({ ...old, scope: change(old.scope ?? Scope.NEW) })),
      );
    },
    [studio, id],
  );
}

/** Auto-set of the channels, the trigger's first; also done by itself while a channel has no scale. */
export function useAutoSet(
  summary: ResultSummary,
  card: Card,
  directory: string,
  channels: readonly Channel[],
): () => Promise<void> {
  const studio = useStudio();
  const set = useScopeSet(card);
  const settings = card.scope ?? Scope.NEW;
  const latest = useRef({ summary, channels, settings });
  useEffect(() => {
    latest.current = { summary, channels, settings };
  }, [summary, channels, settings]);
  const auto = useCallback(async () => {
    const now = latest.current;
    const source = now.channels.find((each) => each.key === now.settings.source) ?? now.channels[0];
    const { reach } = now.summary;
    if (reach === undefined || source === undefined) {
      return;
    }
    const ordered = [source, ...now.channels.filter((each) => each !== source)];
    const columns = ordered.map((each) => each.signal.column);
    const measured = await studio.results.auto(directory, now.summary, columns);
    const keys = ordered.map((each) => each.key);
    set((old) => Scope.auto({ ...old, source: source.key }, keys, measured, reach));
  }, [studio, directory, set]);
  const unset = summary.reach !== undefined && channels.some((each) => settings.channels[each.key] === undefined);
  const columns = channels.map((each) => each.signal.column).join(" ");
  useEffect(() => {
    if (unset) {
      void auto();
    }
    // The channels alone ask it anew: the rows that come do not.
  }, [unset, columns, auto]);
  return auto;
}

/** The screen of the scope `card`, `width` pixels wide, looked at anew as rows come and as it is set. */
export function useScreen(
  summary: ResultSummary,
  card: Card,
  directory: string,
  channels: readonly Channel[],
  width: number,
): Picture | undefined {
  const studio = useStudio();
  const set = useScopeSet(card);
  const { held, level, slope, single, source, per: chosen } = card.scope ?? Scope.NEW;
  const { reach } = summary;
  const per = reach === undefined ? 1e-6 : Scope.per(card.scope ?? Scope.NEW, reach);
  const columns = channels.map((each) => each.signal.column).join(" ");
  const column = (channels.find((each) => each.key === source) ?? channels[0])?.signal.column;
  const [picture, setPicture] = useState<Picture | undefined>(undefined);
  const asked = useRef(0);
  const shown = useRef(0);
  useEffect(() => {
    if (reach === undefined || column === undefined || width === 0) {
      return;
    }
    const turn = (asked.current += 1);
    const look = async () => {
      let screen = held;
      if (screen === undefined) {
        const search = Scope.search(per, reach[1]);
        const fired = await studio.results.trigger(directory, summary, { column, level, slope, ...search });
        screen = Scope.screen(per, reach[1], fired);
      }
      const wanted = columns.split(" ").map(Number);
      const traces = await studio.results.traces(directory, summary, wanted, screen, Math.round(width));
      // A later look may have come back first.
      if (turn > shown.current) {
        shown.current = turn;
        setPicture({ screen, traces });
        if (single && held === undefined && screen.fired !== undefined) {
          const fired = screen;
          set((old) => ({ ...old, held: fired, single: false }));
        }
      }
    };
    // A run replaced or a folder left behind between two looks: the next one finds the new.
    look().catch(() => undefined);
  }, [studio, directory, summary, reach, columns, column, per, chosen, held, level, slope, single, width, set]);
  return picture;
}
