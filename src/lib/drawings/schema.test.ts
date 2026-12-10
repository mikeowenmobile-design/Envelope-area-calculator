import { describe, it, expect } from "vitest";
import { AssembledSchema, parseJsonReply, toModel } from "./schema";
import { classify, scaleFromText } from "./pdf";
import { calculate } from "@/lib/envelope/envelope";
import { plot4 } from "@/lib/envelope/plot4";

describe("drawing reader helpers", () => {
  it("pulls JSON out of a fenced reply", () => {
    expect(parseJsonReply('Here you go:\n```json\n{"a": 1}\n```')).toEqual({ a: 1 });
  });

  it("works out real mm per point from the title block scale", () => {
    const r = scaleFromText("Scale: 1:50 @ A1", 2384, 1684);
    expect(r.scale).toBe(50);
    expect(r.realMmPerPt!).toBeCloseTo(17.64, 1);
  });

  it("recognises Border Oak sheet titles", () => {
    expect(classify(["Drawing Name", "Sections", "Scale:"]).kind).toBe("sections");
    expect(classify(["Drawing Name", "Base above b & b"]).kind).toBe("blockwork");
    expect(classify(["Drawing Name", "First Floor Layout"]).kind).toBe("first-floor");
  });

  it("turns an assembled reply for Plot 4 back into the reference answer", async () => {
    const reply = {
      storeys: plot4.storeys,
      wings: plot4.wings.map((w) => ({ ...w, evidence: "test", confidence: "high" })),
      boxes: plot4.boxes.map((b) => ({ ...b, evidence: "test", confidence: "medium" })),
      assumptions: ["a"],
      questionsForTester: [],
      excluded: [],
    };
    const { model, problems } = toModel(AssembledSchema.parse(JSON.parse(JSON.stringify(reply))));
    expect(problems).toEqual([]);
    const r = await calculate(model);
    expect(r.envelopeArea).toBeCloseTo(542.09, 1);
  });
});

describe("cut-off replies", () => {
  it("keeps the complete part of a reply that ran out of room", () => {
    const cut =
      '{"sheet":{"title":"Ground Floor"},"rooms":[{"name":"Study","heated":true},{"name":"Recessed entrance lobby outside D7-1 (east,';
    const r = parseJsonReply(cut) as { sheet: { title: string }; rooms: unknown[] };
    expect(r.sheet.title).toBe("Ground Floor");
    expect(r.rooms).toHaveLength(1);
  });
  it("sorts the Phillips base layout as a setting-out sheet", () => {
    expect(classify(["Drawing Name", "Base Layout"]).kind).toBe("blockwork");
    expect(classify(["Drawing Name", "Site plan"]).kind).toBe("other");
    expect(classify(["Drawing Name", "Trench Plan"]).kind).toBe("foundations");
  });
});
