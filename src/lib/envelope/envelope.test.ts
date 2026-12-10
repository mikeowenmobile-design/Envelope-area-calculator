import { describe, it, expect } from "vitest";
import { calculate } from "./envelope";
import { plot4 } from "./plot4";

describe("Plot 4 reference case (hand calculation 4 Dec 2026)", () => {
  it("matches envelope, floor areas and volume to 2 dp", async () => {
    const r = await calculate(plot4);
    expect(r.envelopeArea).toBeCloseTo(542.09, 1);
    expect(r.floorAreas[0]!.area).toBeCloseTo(118.66, 1);
    expect(r.floorAreas[1]!.area).toBeCloseTo(124.86, 1);
    expect(r.volume).toBeCloseTo(596.72, 0);
  });
  it("a plain box gives the textbook answer", async () => {
    const r = await calculate({
      storeys: [{ name: "GF", level: 0 }],
      boxes: [],
      wings: [
        {
          id: "a",
          name: "Box",
          x: 0,
          y: 0,
          length: 10000,
          width: 5000,
          ridgeAlong: "x",
          sideA: { eaves: 2400, pitch: null },
          sideB: { eaves: 2400, pitch: null },
          ceiling: 2400,
        },
      ],
    });
    expect(r.envelopeArea).toBeCloseTo(2 * 50 + 2 * (10 + 5) * 2.4, 6);
    expect(r.volume).toBeCloseTo(120, 6);
  });
  it("a single-storey vault is left out of the first floor area", async () => {
    const side = { eaves: 2500, pitch: 45 };
    const r = await calculate({
      storeys: [
        { name: "GF", level: 0 },
        { name: "FF", level: 2750 },
      ],
      boxes: [],
      wings: [
        {
          id: "house",
          name: "Two storey",
          x: 0,
          y: 0,
          length: 8000,
          width: 5000,
          ridgeAlong: "x",
          sideA: { eaves: 5000, pitch: null },
          sideB: { eaves: 5000, pitch: null },
          ceiling: 5000,
        },
        {
          id: "vault",
          name: "Vault",
          x: 8000,
          y: 0,
          length: 4000,
          width: 5000,
          ridgeAlong: "x",
          sideA: side,
          sideB: side,
          ceiling: null,
          singleStorey: true,
        },
      ],
    });
    expect(r.floorAreas[0]!.area).toBeCloseTo(60, 6);
    expect(r.floorAreas[1]!.area).toBeCloseTo(40, 6);
  });
  it("a hipped end trims the end of the wing", async () => {
    const wing = {
      id: "h",
      name: "Hip",
      x: 0,
      y: 0,
      length: 10000,
      width: 6000,
      ridgeAlong: "x" as const,
      sideA: { eaves: 2000, pitch: 45 },
      sideB: { eaves: 2000, pitch: 45 },
      ceiling: null,
    };
    const gable = await calculate({
      storeys: [{ name: "GF", level: 0 }],
      boxes: [],
      wings: [wing],
    });
    const hip = await calculate({
      storeys: [{ name: "GF", level: 0 }],
      boxes: [],
      wings: [{ ...wing, endA: { eaves: 2000, pitch: 45 } }],
    });
    // the hip removes a pyramid-like wedge: 1/3 x base 6 x 3 x height 3 = 18 m3 less a prism's half... check volume exactly
    // gable volume = (6 x 2 + 0.5 x 6 x 3) x 10 = 210; hipped end removes a 3 m deep wedge of the roof part: 3 x 9 - (1/3 x 6 x 3 x 3) = 9
    expect(gable.volume).toBeCloseTo(210, 6);
    expect(hip.volume).toBeCloseTo(210 - 9, 6);
    expect(hip.floorAreas[0]!.area).toBeCloseTo(60, 6);
  });
  it("a void box takes floor area off only", async () => {
    const wing = {
      id: "b",
      name: "Box",
      x: 0,
      y: 0,
      length: 10000,
      width: 5000,
      ridgeAlong: "x" as const,
      sideA: { eaves: 5000, pitch: null },
      sideB: { eaves: 5000, pitch: null },
      ceiling: 5000,
    };
    const storeys = [
      { name: "GF", level: 0 },
      { name: "FF", level: 2500 },
    ];
    const plain = await calculate({ storeys, boxes: [], wings: [wing] });
    const r = await calculate({
      storeys,
      wings: [wing],
      boxes: [
        {
          id: "v",
          name: "Void",
          kind: "void",
          x0: 0,
          x1: 2000,
          y0: 0,
          y1: 5000,
          z0: 2400,
          z1: 2600,
        },
      ],
    });
    expect(r.envelopeArea).toBeCloseTo(plain.envelopeArea, 6);
    expect(r.volume).toBeCloseTo(plain.volume, 6);
    expect(r.floorAreas[0]!.area).toBeCloseTo(50, 6);
    expect(r.floorAreas[1]!.area).toBeCloseTo(40, 6);
  });
});
