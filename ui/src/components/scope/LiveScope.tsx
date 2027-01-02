import { Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { useInks, useSize } from "../../hooks/usePlot";
import { useAutoSet, useKeeping, useReaches, useScope, useScreen } from "../../hooks/useScope";
import { useStudio, useView } from "../../hooks/useStudio";
import { Scope, type ChannelScale } from "../../model/Scope";
import { States, type Drawn } from "../../model/State";
import { ScopeTimes, ScopeValues } from "./ScopeAxes";
import { ScopeChannelRow } from "./ScopeChannelRow";
import { ScopeControls } from "./ScopeControls";
import { ScopeLanes } from "./ScopeLanes";
import { ScopeScreen } from "./ScopeScreen";

/** The seconds a run goes before auto-set is done by itself. */
const SETTLED = 2;

/** The instrument of a live run: a fixed screen with its controls beside it. */
export function LiveScope(props: { tab: Drawn }) {
  const { tab } = props;
  const studio = useStudio();
  const { instrument } = studio.results;
  const running = useView((state) => States.living(States.run(state, tab.directory)));
  const settled = useView((state) => (States.run(state, tab.directory)?.status?.elapsed ?? 0) >= SETTLED);
  const view = useScope(tab);
  const { summary, settings, channels, per, most, held } = view;
  useKeeping(tab.directory, per);
  const holder = useRef<HTMLDivElement>(null);
  const [width] = useSize(holder);
  const inks = useInks(holder);
  const picture = useScreen(view, tab.directory, width);
  const reaches = useReaches(view, tab.directory);
  // The last rows come after Stop: until they are drawn the screen still moves, and one goes back from where it stands.
  const still = !running && summary?.state !== "running" && picture?.last === summary?.reach?.[1];
  const auto = useAutoSet(view, tab.directory, running, settled);
  // Armed to add a channel while there are as many as when it was asked: the one added disarms it.
  const [armed, setArmed] = useState<number>();
  const picking = channels.length === 0 || armed === channels.length;
  const [selected = "", other] = tab.selection;
  const picked = picking && other === undefined && summary !== undefined && summary.signals.length > 0 ? selected : "";
  useEffect(() => {
    if (picked !== "") {
      instrument.pick(picked);
    }
  }, [picked, instrument]);
  const scaled = (key: string): ChannelScale => settings.channels[key] ?? { per: 1, at: 0 };
  const rescale = (key: string, change: Partial<ChannelScale>) => {
    instrument.set((old) => ({ ...old, channels: { ...old.channels, [key]: { ...scaled(key), ...change } } }));
  };
  const retime = (direction: 1 | -1) => {
    const next = Math.min(Scope.next(per, direction), most);
    instrument.set((old) => ({ ...old, per: next }));
    if (held !== undefined) {
      instrument.hold(Scope.retimed(held, next));
    }
  };
  const pan = (divisions: number) => {
    const screen = held ?? picture?.screen;
    if (screen !== undefined && summary?.reach !== undefined) {
      const [from, to] = summary.reach;
      instrument.hold(Scope.moved(screen, divisions * per, { from: summary.keptFrom ?? from, to }));
    }
  };
  const colour = (place: number) => inks?.colours[place % inks.colours.length] ?? "gray";
  const analog = channels.filter((each) => !each.digital);
  const source = analog.find((each) => each.key === settings.source) ?? analog[0];
  const beyond = Scope.beyond(
    analog.flatMap((each) => {
      const trace = picture?.traces.get(each.key);
      const reach = reaches.get(each.key);
      const name = analog.length > 1 ? each.name : undefined;
      return trace === undefined ? [] : [{ trace, scale: scaled(each.key), unit: each.signal.unit, name, reach }];
    }),
  );
  return (
    <div className="scope">
      <div className="scope-display">
        <ScopeValues
          scale={source === undefined ? undefined : scaled(source.key)}
          unit={source?.signal.unit ?? ""}
          colour={source === undefined ? "currentcolor" : colour(source.colour)}
          step={(direction) => {
            if (source !== undefined) {
              rescale(source.key, { per: Scope.next(scaled(source.key).per, direction) });
            }
          }}
        />
        <div className="scope-holder" ref={holder}>
          <ScopeScreen
            picture={picture}
            channels={channels}
            scaled={scaled}
            colour={colour}
            level={settings.level}
            source={source?.key}
            relevel={(level) => {
              instrument.set((old) => ({ ...old, level }));
            }}
            retime={retime}
            pan={pan}
          />
          {channels.length === 0 ? (
            <p className="hint scope-empty">Click a wire of the drawing to see it here.</p>
          ) : null}
        </div>
        <ScopeTimes screen={picture?.screen} step={retime} />
        <ScopeLanes picture={picture} channels={channels} colour={colour} />
      </div>
      <div className="scope-panel">
        <ScopeControls
          view={view}
          screen={picture?.screen}
          rolling={picture?.rolling ?? false}
          beyond={beyond}
          channels={analog.length}
          still={still}
          auto={auto}
          retime={retime}
          pan={pan}
        />
        <span className="scope-label">Channels</span>
        {channels.map((channel) => (
          <ScopeChannelRow
            key={channel.key}
            channel={channel}
            scale={scaled(channel.key)}
            colour={colour(channel.colour)}
            triggers={channel.key === source?.key}
            pick={() => {
              instrument.set((old) => ({ ...old, source: channel.key }));
            }}
            rescale={(change) => {
              rescale(channel.key, change);
            }}
            remove={() => {
              instrument.remove(channel.key);
            }}
          />
        ))}
        <button
          type="button"
          className="scope-add"
          aria-pressed={picking}
          onClick={() => {
            setArmed(armed === channels.length ? undefined : channels.length);
          }}
        >
          {picking ? null : <Plus size={12} />}
          {picking ? "Click a wire..." : "Channel"}
        </button>
      </div>
    </div>
  );
}
