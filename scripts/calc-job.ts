/**
 * Run the app's own calculation on a saved job file, outside the browser.
 * Used by Claude when it reads a drawing pack, so its report and the app always agree.
 *
 *   bun scripts/calc-job.ts path/to/job.envelope.json
 *   (or: npx tsx scripts/calc-job.ts path/to/job.envelope.json)
 *
 * Prints JSON: envelope area, volume, floor areas, envelope split, each wing's section, and the
 * suggested site check points.
 */
import { readFileSync } from "node:fs";
import { calculate, suggestChecks, type Model } from "../src/lib/envelope/envelope";

const path = process.argv[2];
if (!path) {
  console.error("Usage: calc-job <job.envelope.json>");
  process.exit(1);
}
const job = JSON.parse(readFileSync(path, "utf8")) as { model?: Model } & Partial<Model>;
const model: Model = job.model ?? (job as Model);
const r = await calculate(model);
const round = (n: number) => Math.round(n * 1000) / 1000;
console.log(
  JSON.stringify(
    {
      envelopeArea: round(r.envelopeArea),
      volume: round(r.volume),
      floorAreas: r.floorAreas.map((f) => ({ ...f, area: round(f.area) })),
      totalFloorArea: round(r.totalFloorArea),
      split: {
        floors: round(r.split.floors),
        walls: round(r.split.walls),
        ceilings: round(r.split.ceilings),
      },
      wings: r.wingProfiles.map((p) => ({
        name: p.name,
        sectionArea: round(p.profileArea),
        wallA: Math.round(p.wallA),
        wallB: Math.round(p.wallB),
        apex: Math.round(p.apex),
      })),
      checks: suggestChecks(model),
      warnings: r.warnings,
    },
    null,
    2,
  ),
);
