import { useEffect, useRef, useState } from "react";

import { CanvasRenderer } from "../../plot/CanvasRenderer";
import type { Picture, Renderer } from "../../plot/Picture";

/** The drawing of a plot: the frames under, the curves over. */
export function PlotCanvas(props: { picture: Picture | undefined }) {
  const frames = useRef<HTMLCanvasElement>(null);
  const curves = useRef<HTMLCanvasElement>(null);
  const [renderer, setRenderer] = useState<Renderer | undefined>(undefined);
  useEffect(() => {
    if (frames.current !== null && curves.current !== null) {
      setRenderer(new CanvasRenderer(frames.current, curves.current));
    }
  }, []);
  useEffect(() => {
    if (renderer !== undefined && props.picture !== undefined) {
      renderer.draw(props.picture);
    }
  }, [renderer, props.picture]);
  return (
    <>
      <canvas ref={frames} />
      <canvas ref={curves} />
    </>
  );
}
