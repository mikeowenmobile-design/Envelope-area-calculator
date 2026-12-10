import { z } from "zod";
import type { Model, Wing, Box } from "@/lib/envelope/envelope";

// numbers may arrive as "4,455"; null and blank must stay null (z.coerce would turn null into 0)
const toNum = (v: unknown) => (typeof v === "string" ? Number(v.replace(/[,\s]/g, "")) : v);
const num = z.preprocess(toNum, z.number().refine(Number.isFinite, "not a number"));
const numOrNull = z.preprocess(
  (v) => (v === null || v === undefined || v === "" ? null : toNum(v)),
  z.number().refine(Number.isFinite, "not a number").nullable(),
);
const conf = z.enum(["high", "medium", "low"]).catch("low");
const side = z.object({ eaves: num, pitch: numOrNull.catch(null) });

export const AssembledSchema = z.object({
  storeys: z
    .array(
      z.object({
        name: z.string(),
        level: num,
        ceilingHeight: numOrNull.catch(null),
      }),
    )
    .min(1),
  wings: z
    .array(
      z.object({
        name: z.string(),
        x: num,
        y: num,
        length: num,
        width: num,
        ridgeAlong: z.enum(["x", "y"]),
        sideA: side,
        sideB: side,
        ceiling: numOrNull.catch(null),
        evidence: z.string().catch(""),
        confidence: conf,
      }),
    )
    .min(1),
  boxes: z
    .array(
      z.object({
        name: z.string(),
        kind: z.enum(["add", "remove", "void"]),
        x0: num,
        x1: num,
        y0: num,
        y1: num,
        z0: num,
        z1: num,
        evidence: z.string().catch(""),
        confidence: conf,
      }),
    )
    .catch([]),
  assumptions: z.array(z.string()).catch([]),
  questionsForTester: z.array(z.string()).catch([]),
  excluded: z.array(z.string()).catch([]),
});
export type Assembled = z.infer<typeof AssembledSchema>;

/** Pull the JSON object out of a model reply (it may arrive inside a code fence or with words around it).
 *  A reply cut off part-way (the model ran out of output room) is trimmed back to the last complete item
 *  and closed, so the facts that did arrive can still be used. */
export function parseJsonReply(reply: string): unknown {
  const fenced = reply.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced?.[1] ?? reply;
  const start = body.indexOf("{");
  if (start < 0) throw new Error("The AI reply did not contain any JSON");
  const end = body.lastIndexOf("}");
  if (end > start) {
    try {
      return JSON.parse(body.slice(start, end + 1));
    } catch {
      /* fall through to repair */
    }
  }
  const repaired = repairTruncatedJson(body.slice(start));
  if (repaired === undefined) throw new Error("The AI reply was cut off and could not be read");
  return repaired;
}

/** Close a JSON text that was cut off: back up to the last comma outside a string and close the open brackets. */
export function repairTruncatedJson(text: string): unknown {
  const cuts: { idx: number; closers: string }[] = [];
  const stack: string[] = [];
  let inString = false,
    escape = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (escape) escape = false;
      else if (c === "\\") escape = true;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') inString = true;
    else if (c === "{") stack.push("}");
    else if (c === "[") stack.push("]");
    else if (c === "}" || c === "]") stack.pop();
    else if (c === ",") cuts.push({ idx: i, closers: [...stack].reverse().join("") });
  }
  for (let k = cuts.length - 1; k >= 0 && k >= cuts.length - 200; k--) {
    const cut = cuts[k]!;
    try {
      return JSON.parse(text.slice(0, cut.idx) + cut.closers);
    } catch {
      /* try an earlier cut */
    }
  }
  return undefined;
}

const id = () => Math.random().toString(36).slice(2, 9);

/** Turn the assembled reply into the calculator's model, with sanity checks the tester will see. */
export function toModel(a: Assembled): { model: Model; problems: string[] } {
  const problems: string[] = [];
  const wings: Wing[] = a.wings.map((w) => {
    const fixPitch = (p: number | null) => (p == null || p <= 0 || p >= 85 ? null : p);
    const wing: Wing = {
      id: id(),
      name: w.name,
      x: w.x,
      y: w.y,
      length: Math.abs(w.length),
      width: Math.abs(w.width),
      ridgeAlong: w.ridgeAlong,
      sideA: { eaves: w.sideA.eaves, pitch: fixPitch(w.sideA.pitch) },
      sideB: { eaves: w.sideB.eaves, pitch: fixPitch(w.sideB.pitch) },
      ceiling: w.ceiling,
      note: w.evidence,
      confidence: w.confidence,
    };
    if (wing.length < 500 || wing.width < 500)
      problems.push(`${w.name}: size ${wing.length} × ${wing.width} mm looks wrong`);
    if (wing.length > 60000 || wing.width > 60000)
      problems.push(`${w.name}: size looks too large - check it is in mm`);
    if (wing.ceiling == null && wing.sideA.pitch == null && wing.sideB.pitch == null)
      problems.push(`${w.name}: has no ceiling height or roof pitch`);
    return wing;
  });
  const boxes: Box[] = a.boxes.map((b) => ({
    id: id(),
    name: b.name,
    kind: b.kind,
    x0: Math.min(b.x0, b.x1),
    x1: Math.max(b.x0, b.x1),
    y0: Math.min(b.y0, b.y1),
    y1: Math.max(b.y0, b.y1),
    z0: Math.min(b.z0, b.z1),
    z1: Math.max(b.z0, b.z1),
    note: b.evidence,
    confidence: b.confidence,
  }));
  const storeys = [...a.storeys]
    .sort((p, q) => p.level - q.level)
    .map((s) => ({ name: s.name, level: s.level, ceilingHeight: s.ceilingHeight }));
  if (Math.abs(storeys[0]?.level ?? 0) > 1)
    problems.push("The lowest storey is not at level 0 - heights should be above the ground floor");
  return { model: { storeys, wings, boxes }, problems };
}
