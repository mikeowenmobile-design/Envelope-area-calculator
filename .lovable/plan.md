# Envelope Area Calculator

Built outside Lovable and synced through GitHub. Read this before changing anything.

## Purpose
Envelope area, floor area per storey and volume for air tightness testing, measured to
ATTMA TSL1 Issue 4 (section 2) and CIBSE TM23:2022 (sections 2.2, 4.2.1 and 6.1), with a
printable calculation record and a site check sheet. For a UK ATTMA tester (Huramic Ltd).

## How it works
- `src/lib/envelope/envelope.ts` — the calculation engine. Each part of the house is a "wing":
  a plan rectangle (internal finished faces, mm) extruded along its ridge with one cross-section
  (wall heights, roof pitches, optional flat ceiling). Boxes are added (dormers, bays) or cut out
  (recessed porches, garages). The solids are joined with `manifold-3d` (WASM); envelope area is
  the joined surface area, volume its volume, floor areas are slices just above each storey level.
- `src/lib/envelope/plot4.ts` + `envelope.test.ts` — the reference case (Plot 4 The White House,
  Luston): envelope 542.09 m², GF 118.66 m², FF 124.86 m², volume 596.72 m³. Keep this test passing.
- `src/lib/envelope/job.ts` — job details, autosave in the browser, save/open job files.
- `src/components/calc/*` — inputs, plan and section sketches, results, SAP comparison,
  site check sheet, and the print-only calculation record (Print / PDF).
- `src/routes/index.tsx` — the single page. Rendered on the client only.

## Rules
- Do not change the calculation engine without running `npm test`.
- All lengths are entered in mm, heights above ground floor finished level.

## Next stage (not built yet)
Drop in a PDF drawing pack and have AI read the plans and sections into wings for the tester to
confirm. Model calls must go through Lovable's AI gateway from a server function.
