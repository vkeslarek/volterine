import type { Viewport } from "../model/Viewport";

/** The dots of the grid, every fifth step when the view is far. */
export function Grid(props: { viewport: Viewport }) {
  const { viewport } = props;
  const scale = viewport.scale();
  const step = scale < 7 ? scale * 5 : scale;
  const shift = `translate(${String((viewport.x % step) - step / 2)} ${String((viewport.y % step) - step / 2)})`;
  return (
    <>
      <defs>
        <pattern id="grid" width={step} height={step} patternUnits="userSpaceOnUse" patternTransform={shift}>
          <circle className="grid-dot" cx={step / 2} cy={step / 2} r={Math.min(1.2, scale / 12)} />
        </pattern>
      </defs>
      <rect className="grid" width="100%" height="100%" fill="url(#grid)" />
    </>
  );
}
