//! The picture of a plot taken out as SVG, and the text of a measurement as the drawing names its curves.

import { describe, expect, it } from "vitest";

import { Curves } from "../../src/model/Curve";
import { Measures } from "../../src/model/Measures";
import { Subjects } from "../../src/model/Subjects";
import { AxisScale } from "../../src/plot/AxisScale";
import { VectorPainter } from "../../src/plot/VectorPainter";

describe("a picture taken out", () => {
  it("holds the dense curve as drawn, the cursors, the names and the measurements, as XML", () => {
    const side = {
      scale: new AxisScale({ from: 0, to: 2 }),
      ticks: [{ value: 0, share: 0, label: "0" }],
      unit: "V",
      title: "V",
    };
    const svg = VectorPainter.svg({
      background: "white",
      legend: [
        { name: "a<b & c", colour: "red" },
        { name: "bit(v(q8), 0)", colour: "blue" },
      ],
      marks: [{ name: "A", x: 50, top: 0, bottom: 100, nameAt: 12 }],
      notes: ["rms(a) = 1 V"],
      picture: {
        width: 120,
        height: 130,
        ratio: 1,
        ink: { text: "black", line: "gray", font: "11px mono" },
        panes: [
          {
            box: { left: 10, top: 10, width: 100, height: 100 },
            x: new AxisScale({ from: 0, to: 1 }),
            ticks: [],
            labelled: true,
            left: side,
            right: undefined,
            curves: [
              {
                side: "left",
                colour: "red",
                trace: {
                  kind: "columns",
                  span: { from: 0, to: 1, logarithmic: false },
                  least: Float64Array.of(0, 1),
                  greatest: Float64Array.of(2, 1),
                },
              },
            ],
          },
        ],
      },
    });
    // Two columns: from the least to the greatest of each, at its middle.
    expect(svg).toContain('d="M35.00 110.00L35.00 10.00L85.00 60.00L85.00 60.00"');
    expect(svg).toContain(">a&lt;b &amp; c</text>");
    expect(svg).toContain(">rms(a) = 1 V</text>");
    expect(svg).toContain('x1="50" x2="50"');
    // The second name does not fit beside the first and takes a row of its own, above the panes.
    expect(svg).toContain('<rect x="8" y="20"');
    expect(svg).toContain("translate(0 32)");
  });
});

describe("a dense curve taken out on a logarithmic axis", () => {
  it("runs to the foot of the axis and out of the frame where it is zero or less", () => {
    const side = { scale: new AxisScale({ from: 1, to: 100 }, true), ticks: [], unit: "V", title: "V" };
    const svg = VectorPainter.svg({
      background: "white",
      legend: [],
      marks: [],
      notes: [],
      picture: {
        width: 120,
        height: 130,
        ratio: 1,
        ink: { text: "black", line: "gray", font: "11px mono" },
        panes: [
          {
            box: { left: 10, top: 10, width: 100, height: 100 },
            x: new AxisScale({ from: 0, to: 1 }),
            ticks: [],
            labelled: false,
            left: side,
            right: undefined,
            curves: [
              {
                side: "left",
                colour: "red",
                trace: {
                  kind: "columns",
                  span: { from: 0, to: 1, logarithmic: false },
                  least: Float64Array.of(-10, 0),
                  greatest: Float64Array.of(10, 10),
                },
              },
            ],
          },
        ],
      },
    });
    expect(svg).toContain('d="M35.00 114.00L35.00 60.00L53.00 114.00M85.00 114.00L85.00 60.00"');
  });
});

describe("a measurement picked on a curve", () => {
  it("is written with the names the curve has", () => {
    const measure = {
      id: 1,
      between: false,
      asked: { kind: "picked", name: "delay", curves: [Curves.computed("v(a) * 2")], numbers: ["1"] },
    } as const;
    expect(Measures.text(measure, new Subjects(undefined))).toBe("delay((v(a) * 2), 1)");
  });
});
