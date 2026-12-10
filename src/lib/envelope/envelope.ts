/**
 * Envelope area engine - ATTMA TSL1 / CIBSE TM23 measurement rules.
 *
 * The heated volume is modelled as a set of "wings": each wing is a plan rectangle,
 * measured to internal finished faces, extruded along its ridge with one cross-section
 * (walls, slopes and an optional flat ceiling). Boxes can be added (dormers, bays) or
 * removed (recessed porches, integral garages, double-height voids are NOT removed).
 *
 * The engine unions the solids, then reads off:
 *   - envelope area  = total surface area of the union (TSL1 2.1: walls + roof/ceiling + lowest floor,
 *                      no deductions at junctions of internal walls/floors)
 *   - volume         = volume of the union (internal walls, floors, voids not deducted)
 *   - floor area per storey = plan area of a horizontal slice just above that storey's FFL
 *   - a split of the envelope into floors / walls / ceilings & roof, from the face normals.
 *
 * Units: inputs in millimetres, outputs in m² and m³.
 */
import Module from "manifold-3d";
import type { Manifold as ManifoldSolid, ManifoldToplevel } from "manifold-3d";

export type Side = {
  /** height above GF FFL (mm) where the wall meets the sloped ceiling, or the wall height if no slope */
  eaves: number;
  /** roof pitch in degrees for the sloped ceiling rising from this side; null = wall runs straight up to the flat ceiling */
  pitch: number | null;
};

export type Wing = {
  id: string;
  name: string;
  /** internal plan corner (mm) - the minimum x and minimum y of the rectangle */
  x: number;
  y: number;
  /** internal length along the ridge (mm) */
  length: number;
  /** internal width across the ridge = section width (mm) */
  width: number;
  /** direction the ridge runs on plan */
  ridgeAlong: "x" | "y";
  /** side A is the side at the smaller coordinate across the ridge, side B the larger */
  sideA: Side;
  sideB: Side;
  /** flat ceiling height above GF FFL (mm); null = vaulted to the apex */
  ceiling: number | null;
  /** floor level of this wing above GF FFL (mm), normally 0 */
  base?: number;
  /** hipped end: sloped ceiling rising from the end wall at the start (A) or end (B) of the ridge.
   *  Absent or null = gable end (wall straight up). */
  endA?: Side | null;
  endB?: Side | null;
  /** single storey: no floor above this wing's base (a vaulted or double-height room). Upper storeys'
   *  floor areas leave it out; the envelope and volume are unchanged. */
  singleStorey?: boolean;
  /** where the figures came from (e.g. the AI's evidence), shown to the tester */
  note?: string;
  /** how sure the drawing reader was */
  confidence?: "high" | "medium" | "low";
};

export type Box = {
  id: string;
  name: string;
  /** add = dormer/bay; remove = recess/garage; void = open space with no floor (stairwell, gallery void):
   *  leaves the envelope and volume alone and only takes its plan area off any storey whose level it spans */
  kind: "add" | "remove" | "void";
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z0: number;
  z1: number;
  note?: string;
  confidence?: "high" | "medium" | "low";
};

export type Storey = {
  name: string;
  /** finished floor level above GF FFL (mm) */
  level: number;
  /** finished floor to ceiling height (mm) - used only to suggest site check measurements */
  ceilingHeight?: number | null;
};

export type Model = {
  storeys: Storey[];
  wings: Wing[];
  boxes: Box[];
};

export type Result = {
  envelopeArea: number;
  volume: number;
  floorAreas: { name: string; level: number; area: number }[];
  totalFloorArea: number;
  split: { floors: number; walls: number; ceilings: number };
  wingProfiles: {
    id: string;
    name: string;
    profile: [number, number][];
    profileArea: number;
    wallA: number;
    wallB: number;
    apex: number;
  }[];
  warnings: string[];
};

let wasmPromise: Promise<ManifoldToplevel> | null = null;
async function wasm() {
  if (!wasmPromise) {
    wasmPromise = (async () => {
      const w = await Module();
      w.setup();
      return w;
    })();
  }
  return wasmPromise;
}

/** Cross-section polygon of a wing in (u, z), u = 0..width from side A. Convex, counter-clockwise, mm. */
export function wingProfile(w: Wing): [number, number][] {
  const W = w.width;
  const base = w.base ?? 0;
  const lines: { a: number; b: number }[] = []; // z = a + b*u, ceiling limits
  if (w.ceiling != null) lines.push({ a: w.ceiling, b: 0 });
  if (w.sideA.pitch != null) {
    const t = Math.tan((w.sideA.pitch * Math.PI) / 180);
    lines.push({ a: w.sideA.eaves, b: t });
  }
  if (w.sideB.pitch != null) {
    const t = Math.tan((w.sideB.pitch * Math.PI) / 180);
    lines.push({ a: w.sideB.eaves + t * W, b: -t });
  }
  if (lines.length === 0) throw new Error(`${w.name}: needs a flat ceiling height or a roof pitch`);
  const top = (u: number) => Math.min(...lines.map((l) => l.a + l.b * u));
  const us = new Set<number>([0, W]);
  for (let i = 0; i < lines.length; i++)
    for (let j = i + 1; j < lines.length; j++) {
      const li = lines[i]!,
        lj = lines[j]!;
      const db = li.b - lj.b;
      if (Math.abs(db) < 1e-12) continue;
      const u = (lj.a - li.a) / db;
      if (u > 0 && u < W) us.add(u);
    }
  const sorted = [...us].sort((p, q) => p - q);
  const pts: [number, number][] = [
    [0, base],
    [W, base],
  ];
  for (const u of [...sorted].reverse()) pts.push([u, top(u)]);
  // drop collinear points on the top edge
  const out: [number, number][] = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[(i - 1 + pts.length) % pts.length]!,
      c = pts[i]!,
      n = pts[(i + 1) % pts.length]!;
    const cross = (c[0] - p[0]) * (n[1] - c[1]) - (c[1] - p[1]) * (n[0] - c[0]);
    if (Math.abs(cross) > 1e-6) out.push(c);
  }
  return out;
}

function polyArea(p: [number, number][]) {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const [x1, y1] = p[i]!,
      [x2, y2] = p[(i + 1) % p.length]!;
    s += x1 * y2 - x2 * y1;
  }
  return Math.abs(s) / 2;
}

const M = 0.001; // mm -> m
/** mm -> m, snapped to the nearest mm so that wings typed to meet (e.g. 8133.2 + 4108.0 and 12241.1) really touch */
const mm = (v: number) => Math.round(v) * M;

export async function calculate(model: Model): Promise<Result> {
  const { Manifold } = await wasm();
  const warnings: string[] = [];
  const solids: ManifoldSolid[] = [];
  const upperSolids: ManifoldSolid[] = []; // wings that have floors above their base
  const lowestBase = Math.min(0, ...model.wings.map((w) => w.base ?? 0));
  const wingProfiles: Result["wingProfiles"] = [];

  for (const w of model.wings) {
    if (!(w.length > 0 && w.width > 0)) {
      warnings.push(`${w.name}: length and width must be above zero`);
      continue;
    }
    const prof = wingProfile(w);
    const topAt = (u: number) =>
      Math.max(...prof.filter((p) => Math.abs(p[0] - u) < 1e-6).map((p) => p[1]));
    wingProfiles.push({
      id: w.id,
      name: w.name,
      profile: prof,
      profileArea: polyArea(prof) * M * M,
      wallA: topAt(0),
      wallB: topAt(w.width),
      apex: Math.max(...prof.map((p) => p[1])),
    });
    const pts: [number, number, number][] = [];
    for (const [u, z] of prof)
      for (const t of [0, w.length]) {
        const X = w.ridgeAlong === "y" ? w.x + u : w.x + t;
        const Y = w.ridgeAlong === "y" ? w.y + t : w.y + u;
        pts.push([mm(X), mm(Y), mm(z)]);
      }
    let wingSolid = Manifold.hull(pts);
    const ends = [w.endA, w.endB];
    if (ends.some((e) => e && e.pitch != null && e.pitch > 0)) {
      // sloped ceiling rising from the end walls: intersect with a prism whose profile runs along the ridge
      const base = w.base ?? 0;
      const top = Math.max(...prof.map((p) => p[1])) + 1;
      const L = w.length;
      const run = (e: Side | null | undefined) =>
        e && e.pitch != null && e.pitch > 0
          ? Math.min(L, (top - e.eaves) / Math.tan((e.pitch * Math.PI) / 180))
          : 0;
      const eA = w.endA,
        eB = w.endB;
      const endProf: [number, number][] = [
        [0, base],
        [L, base],
      ];
      if (run(eB) > 0) endProf.push([L, eB!.eaves], [L - run(eB), top]);
      else endProf.push([L, top]);
      if (run(eA) > 0) endProf.push([run(eA), top], [0, eA!.eaves]);
      else endProf.push([0, top]);
      const ep: [number, number, number][] = [];
      for (const [t, z] of endProf)
        for (const u of [0, w.width]) {
          const X = w.ridgeAlong === "y" ? w.x + u : w.x + t;
          const Y = w.ridgeAlong === "y" ? w.y + t : w.y + u;
          ep.push([mm(X), mm(Y), mm(z)]);
        }
      wingSolid = wingSolid.intersect(Manifold.hull(ep));
    }
    solids.push(wingSolid);
    if (!w.singleStorey) upperSolids.push(wingSolid);
  }
  const boxSolid = (b: Box) => {
    const pts: [number, number, number][] = [];
    for (const X of [b.x0, b.x1])
      for (const Y of [b.y0, b.y1]) for (const Z of [b.z0, b.z1]) pts.push([mm(X), mm(Y), mm(Z)]);
    return Manifold.hull(pts);
  };
  for (const b of model.boxes.filter((b) => b.kind === "add")) {
    solids.push(boxSolid(b));
    upperSolids.push(boxSolid(b));
  }
  if (solids.length === 0) throw new Error("Nothing to calculate - add at least one wing");
  const removes = model.boxes.filter((b) => b.kind === "remove").map(boxSolid);
  let solid = Manifold.union(solids);
  for (const r of removes) solid = solid.subtract(r);
  // solid used for upper storeys' floor areas: single-storey wings (vaults, double-height rooms) left out
  let upperSolid = solid;
  if (model.wings.some((w) => w.singleStorey)) {
    upperSolid = upperSolids.length ? Manifold.union(upperSolids) : Manifold.union([]);
    for (const r of removes) upperSolid = upperSolid.subtract(r);
  }

  const envelopeArea = solid.surfaceArea();
  const volume = solid.volume();
  const floorAreas = model.storeys.map((s) => ({
    name: s.name,
    level: s.level,
    area: (() => {
      let base = s.level <= lowestBase ? solid : upperSolid;
      for (const v of model.boxes.filter(
        (b) => b.kind === "void" && b.z0 <= s.level + 1 && b.z1 >= s.level + 1,
      ))
        base = base.subtract(boxSolid(v));
      return base.slice((s.level + 1) * M).area();
    })(),
  }));

  // split by face orientation
  const mesh = solid.getMesh();
  const v = mesh.vertProperties,
    np = mesh.numProp,
    tv = mesh.triVerts;
  const split = { floors: 0, walls: 0, ceilings: 0 };
  const P = (k: number) => v[k] ?? 0;
  for (let i = 0; i < tv.length; i += 3) {
    const a = (tv[i] ?? 0) * np,
      b = (tv[i + 1] ?? 0) * np,
      c = (tv[i + 2] ?? 0) * np;
    const ux = P(b) - P(a),
      uy = P(b + 1) - P(a + 1),
      uz = P(b + 2) - P(a + 2);
    const wx = P(c) - P(a),
      wy = P(c + 1) - P(a + 1),
      wz = P(c + 2) - P(a + 2);
    const nx = uy * wz - uz * wy,
      ny = uz * wx - ux * wz,
      nz = ux * wy - uy * wx;
    const len = Math.hypot(nx, ny, nz);
    const area = len / 2;
    const cz = nz / (len || 1);
    if (cz < -0.99) split.floors += area;
    else if (Math.abs(cz) < 0.01) split.walls += area;
    else split.ceilings += area;
  }
  return {
    envelopeArea,
    volume,
    floorAreas,
    totalFloorArea: floorAreas.reduce((s, f) => s + f.area, 0),
    split,
    wingProfiles,
    warnings,
  };
}

export type CheckPoint = { id: string; what: string; drawing: number };

/** Suggested on-site reference check points (TSL1 2.2 asks for at least two).
 *  Wings that run on from each other along the same ridge line are measured as one length. */
export function suggestChecks(model: Model): CheckPoint[] {
  const checks: CheckPoint[] = [];
  type Chain = {
    name: string;
    ridgeAlong: "x" | "y";
    start: number;
    end: number;
    cross: number;
    width: number;
  };
  const chains: Chain[] = [];
  const sorted = [...model.wings].sort((a, b) => (a.ridgeAlong === "y" ? a.y - b.y : a.x - b.x));
  for (const w of sorted) {
    const cross = w.ridgeAlong === "y" ? w.x : w.y;
    const start = w.ridgeAlong === "y" ? w.y : w.x;
    const c = chains.find(
      (c) =>
        c.ridgeAlong === w.ridgeAlong &&
        Math.abs(c.cross - cross) < 1 &&
        Math.abs(c.width - w.width) < 1 &&
        Math.abs(c.end - start) < 1,
    );
    if (c) {
      c.end = start + w.length;
      c.name = c.name.split(" - ")[0] ?? c.name;
    } else
      chains.push({
        name: w.name,
        ridgeAlong: w.ridgeAlong,
        start,
        end: start + w.length,
        cross,
        width: w.width,
      });
  }
  chains.sort((a, b) => (b.end - b.start) * b.width - (a.end - a.start) * a.width);
  chains.forEach((c, i) => {
    checks.push({
      id: `len-${i}`,
      what: `${c.name}: internal length, wall to wall along the ridge`,
      drawing: Math.round(c.end - c.start),
    });
    checks.push({
      id: `wid-${i}`,
      what: `${c.name}: internal width, wall to wall`,
      drawing: Math.round(c.width),
    });
  });
  model.storeys.forEach((s, i) => {
    if (s.ceilingHeight)
      checks.push({
        id: `clg-${i}`,
        what: `${s.name}: floor to ceiling`,
        drawing: Math.round(s.ceilingHeight),
      });
  });
  model.wings.forEach((w) => {
    if (w.ceiling == null) return;
    const storey = [...model.storeys]
      .sort((a, b) => b.level - a.level)
      .find((s) => s.level < w.ceiling!);
    if (storey && storey.level > 0)
      checks.push({
        id: `wclg-${w.id}`,
        what: `${w.name}: ${storey.name} floor to flat ceiling`,
        drawing: Math.round(w.ceiling - storey.level),
      });
  });
  const seen = new Set<string>();
  return checks.filter((c) => {
    const k = `${c.what}|${c.drawing}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
