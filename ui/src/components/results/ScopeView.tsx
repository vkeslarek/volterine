import { useRef } from "react";

import { useInks, useSize } from "../../hooks/usePlot";
import { useAutoSet, useChannels, useScopeSet, useScreen } from "../../hooks/useScope";
import type { Card } from "../../model/Board";
import type { ResultSummary } from "../../model/ResultAnswers";
import { Scope, type ChannelScale } from "../../model/Scope";
import { ScopeChannels } from "./ScopeChannels";
import { ScopeScreen } from "./ScopeScreen";
import { ScopeTools } from "./ScopeTools";

/** A scope of the board on the signals of a transient, working while the run goes. */
export function ScopeView(props: { summary: ResultSummary; card: Card; directory: string }) {
  const { summary, card, directory } = props;
  const settings = card.scope ?? Scope.NEW;
  const holder = useRef<HTMLDivElement>(null);
  const [width] = useSize(holder);
  const inks = useInks(holder);
  const set = useScopeSet(card);
  const channels = useChannels(summary, card);
  const auto = useAutoSet(summary, card, directory, channels);
  const picture = useScreen(summary, card, directory, channels, width);
  const per = summary.reach === undefined ? 1e-6 : Scope.per(settings, summary.reach);
  const source = channels.find((each) => each.key === settings.source) ?? channels[0];
  if (summary.analysis !== "transient") {
    return <p className="hint statistics-said">A scope shows a signal over time: run the transient.</p>;
  }
  const scaled = (key: string): ChannelScale => settings.channels[key] ?? { per: 1, at: 0 };
  const rescale = (key: string, change: Partial<ChannelScale>) => {
    set((old) => ({ ...old, channels: { ...old.channels, [key]: { ...scaled(key), ...change } } }));
  };
  const retime = (direction: 1 | -1) => {
    set((old) => ({ ...old, per: Scope.next(per, direction) }));
  };
  const colour = (place: number) => inks?.colours[place % inks.colours.length] ?? "gray";
  return (
    <div className="scope" ref={holder}>
      <ScopeTools
        settings={settings}
        channels={channels}
        per={per}
        screen={picture?.screen}
        said={picture === undefined ? "" : Scope.said(picture.screen, summary.keptFrom)}
        auto={auto}
        set={set}
        retime={retime}
      />
      <ScopeChannels channels={channels} scaled={scaled} colour={colour} rescale={rescale} />
      <ScopeScreen
        picture={picture}
        channels={channels}
        scaled={scaled}
        colour={colour}
        level={settings.level}
        source={source?.key}
        relevel={(level) => {
          set((old) => ({ ...old, level }));
        }}
        retime={retime}
      />
    </div>
  );
}
