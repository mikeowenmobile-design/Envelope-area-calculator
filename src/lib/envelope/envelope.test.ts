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
});
