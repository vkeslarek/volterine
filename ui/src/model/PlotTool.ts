/** What a drag or a click on a plot does: one tool is held at a time, for each result. */

/** The tool held. */
export type PlotTool = "move" | "zoom" | "a" | "b" | "marker";

/** One tool as its button names it. */
export interface Tooling {
  readonly tool: PlotTool;
  readonly label: string;
  /** What it does, and the key that does it wherever the pointer is. */
  readonly hint: string;
}

/** The tools of a plot. */
export class PlotTools {
  /** The tool a result starts with. */
  public static readonly START: PlotTool = "move";

  public static readonly ALL: readonly Tooling[] = [
    {
      tool: "move",
      label: "Move",
      hint: "drag to pan, with Shift to zoom to a box; Ctrl with a drag and the middle button pan with any tool",
    },
    { tool: "zoom", label: "Zoom to a box", hint: "drag over what to see; Shift with a drag does it with any tool" },
    { tool: "a", label: "Cursor A", hint: "click where it stands, then Move again; A over the plot" },
    { tool: "b", label: "Cursor B", hint: "click where it stands, then Move again; B over the plot" },
    { tool: "marker", label: "Marker", hint: "click to leave one, then Move again; M over the plot" },
  ];
}
