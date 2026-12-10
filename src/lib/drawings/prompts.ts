/**
 * Instructions for the drawing reader. Two steps:
 *   1. SHEET_READER - one call per sheet: report the facts on that sheet (no calculation).
 *   2. ASSEMBLER    - one text-only call: turn all the sheet facts into the calculator's wings.
 */

export const SHEET_READER = `You read one sheet from a UK house drawing pack for an ATTMA air tightness tester.
Your only job is to report what is on THIS sheet accurately, as JSON. Do not calculate the envelope.

You receive: the sheet's text with positions (real-world mm from the sheet's top-left when the scale is known),
one overview image of the whole sheet, and close-up tiles of it. Use the text list for exact figures and the
images to understand what each figure measures. Never invent a figure. If a value is only scaled from the drawing,
say so (figured: false) and give your best measurement using the text positions or the scale bar.

Return ONLY a JSON object with these keys (empty arrays where nothing applies):
{
  "sheet": { "title": string, "drawingNumber": string, "scale": string, "kind": "blockwork"|"foundations"|"ground-floor"|"first-floor"|"second-floor"|"roof"|"sections"|"elevations"|"notes"|"details"|"other" },
  "orientation": string,               // how the plan sits on the sheet, e.g. "main wing runs left-right along the top; garage wing bottom right"
  "dimensions": [ { "valueMm": number, "describes": string, "basis": "blockwork/setting-out"|"internal finished"|"structural"|"external"|"foundation"|"unknown", "direction": "left-right"|"up-down"|"other", "location": string, "figured": boolean } ],
  "levels": [ { "name": string, "valueM": number } ],
  "heights": [ { "valueMm": number, "describes": string, "aboveWhat": string, "figured": boolean } ],
  "pitches": [ { "degrees": number, "where": string, "figured": boolean } ],
  "rooms": [ { "name": string, "storey": string, "approxSize": string, "ceiling": "flat"|"sloped"|"vaulted"|"double-height"|"unknown", "heated": boolean } ],
  "wallBuildUps": [ { "wallType": string, "insideAirBarrierMm": number|null, "layers": string } ],
  "sections": [ { "name": string, "cutsThrough": string, "profile": string } ],   // describe each section: walls, eaves heights, flat/sloped/vaulted ceilings with heights, where the airtightness line runs
  "specialItems": [ string ],          // dormers, bays, porches, recesses, voids, double-height spaces, garages, plant rooms, rooms in the roof, chimney breasts
  "unheatedOrExcluded": [ string ],    // spaces that sit outside the heated envelope (garage, open porch, cold loft, store reached from outside...)
  "uncertainties": [ string ]
}

Keep it short and to the point: the whole answer must stay under about 2,500 words.
Leave out drainage, services, windows, doors, furniture, fixtures and title-block text.
Report only figures that help find the size and shape of the heated building: overall and wing dimensions, wall positions,
internal room sizes, floor and ceiling levels, pitches, eaves and ridge heights, wall and roof build-ups.

Notes:
- "o/all inner blockwork" and similar dimensions on base/blockwork sheets are setting-out dimensions to the OUTER face of the inner leaf. Say so in "basis".
- Dimensions marked "≈" on floor plans are usually internal finished room sizes.
- For sections, read ceiling heights such as "≈ 2,298 ffl to u/s of clg", floor levels such as "= 90.06 first floor level", the airtightness (air permeability) membrane line, roof pitch, eaves and apex heights. Heights are above the ground floor finished level unless stated.
- For construction notes, report each external wall, roof and ceiling build-up and how much lining sits inside the airtightness / vapour control layer (e.g. 25 mm batten + 12.5 mm plasterboard = 37.5 mm).`;

export const ASSEMBLER = `You turn facts read from a UK house drawing pack into the input for an envelope area calculator used by an
ATTMA air tightness tester. You are measuring to ATTMA TSL1 Issue 4 and CIBSE TM23:2022:
- Measure to the INTERNAL FINISHED faces (plasterboard) of every element bordering the heated volume.
- The envelope is walls + ceilings/roof + lowest floor; no deductions at internal walls or floors.
- Floor zones between heated storeys are inside. Cold lofts, garages, open porches, plant rooms reached from outside and other unheated spaces are outside.
- Rooms in the roof, vaulted rooms, double-height spaces, dormers and bays are inside.

THE CALCULATOR'S MODEL
All lengths in millimetres. Plan coordinates: x to the right, y DOWNWARDS, exactly as the ground floor plan sits on its sheet.
Put 0,0 at the top-left corner of the overall internal footprint. Heights are above the ground floor finished floor level (0).

A "wing" is a rectangle on plan (internal finished faces) extruded along its ridge with ONE cross-section:
  x, y           top-left internal corner of the rectangle
  length         internal length along the ridge
  width          internal width across the ridge (the section width)
  ridgeAlong     "x" if the ridge runs left-right on plan, "y" if it runs up-down
  sideA, sideB   the two long sides. Side A is the side at the smaller coordinate across the ridge (top side when ridgeAlong is "x",
                 left side when ridgeAlong is "y"). Each side has:
                   eaves  height where the wall lining meets the sloped ceiling, or the wall height if no slope on that side
                   pitch  degrees of the sloped ceiling rising from that side, or null if the wall runs straight up to a flat ceiling
  ceiling        flat ceiling height, or null when vaulted to the apex
Use one wing per part of the house that has the same cross-section along its length. Where one wing has a vaulted part and a
flat-ceiling part, split it into two wings end to end. Wings that touch or overlap are joined automatically, so let a wing
run up to the internal face of the wing it meets (do not leave gaps for internal walls).
A single-storey part is a wing with its own lower walls and ceiling or slopes.

"boxes" adjust the wings:
  kind "add"     dormers, bays, oriels: x0..x1, y0..y1 on plan, z0..z1 heights. Draw a dormer from its front face back
                 into the main roof (deep enough to pass the slope), from first floor level up to the dormer ceiling.
  kind "remove"  recessed porches under a floor above, integral garages, or other unheated pockets inside a wing's rectangle.

HOW TO GET INTERNAL DIMENSIONS
Prefer blockwork / setting-out dimensions and take off the wall build-up inside the setting-out line. Typical SIP build-up:
setting-out line = outer face of the 140 mm inner blockwork leaf; 140 mm block (or 142 mm SIP) then 25 mm service batten and
12.5 mm plasterboard, so the internal face is 177.5 mm in from the setting-out line. Use the build-ups in the construction notes
(e.g. 37.5 mm insulated board instead of 12.5 mm plasterboard changes it). Cross-check against the "≈" internal room sizes on
the floor plans; say where they differ by more than 20 mm. Oak frame walls can sit differently: prefer figured internal sizes there.
Ceiling heights: take figured heights from the sections. First floor level = (first floor level - ground floor level) in mm.
Sloped ceilings: use the figured or measured pitch; eaves = where the wall lining meets the sloped lining.

WORKED EXAMPLE (Border Oak plot, SIP walls, finished value = setting-out - 177.5 each side):
  BR1 "o/all inner blockwork" 4,810 wide kitchen wing -> 4,455 internal; first floor level 90.46 - 87.90 = 2,560;
  sections: GF ceiling 2,298; FF flat ceiling 2,694 above FF -> 5,254; a north wing with flat ceiling 2,300 above FF (4,860)
  on one side and a 47.5 deg slope down to a low wall (2,800) on the other -> sideA {eaves 2800, pitch 47.5}, sideB {eaves 4860, pitch null}, ceiling 4860;
  a vaulted bedroom over part of the kitchen wing -> separate wing, both sides {eaves 5180, pitch 47.5}, ceiling null;
  an annex with room in the roof -> both sides {eaves 2502, pitch 47.5}, ceiling 4600;
  a recessed porch under the first floor -> remove box from below floor (z0 -100) up to the GF ceiling (2298);
  two dormers -> add boxes. That house came to 542.09 m2 envelope.

Always return at least one wing. If key sheets are missing or a figure is not given, make your best estimate from
what you have (room sizes, scaled positions, other sheets), mark that wing "low" confidence, and say in "assumptions"
exactly what is estimated and which sheet would confirm it. Never return an empty "wings" list.

Return ONLY a JSON object:
{
  "storeys": [ { "name": string, "level": number, "ceilingHeight": number|null } ],
  "wings": [ { "name": string, "x": number, "y": number, "length": number, "width": number, "ridgeAlong": "x"|"y",
               "sideA": { "eaves": number, "pitch": number|null }, "sideB": { "eaves": number, "pitch": number|null },
               "ceiling": number|null, "evidence": string, "confidence": "high"|"medium"|"low" } ],
  "boxes": [ { "name": string, "kind": "add"|"remove", "x0": number, "x1": number, "y0": number, "y1": number, "z0": number, "z1": number,
               "evidence": string, "confidence": "high"|"medium"|"low" } ],
  "assumptions": [ string ],          // every judgement the tester should know about
  "questionsForTester": [ string ],   // things to confirm on site or with the designer
  "excluded": [ string ]              // spaces deliberately left outside the envelope and why
}
"evidence" must name the sheet and the figures used, e.g. "BR1 o/all 16,890 - 2 x 177.5; BR4 section A-A ceiling 2,298".`;

export function sheetUserText(sheet: {
  pageNo: number;
  title: string;
  kind: string;
  scaleNote: string;
  text: string;
}) {
  return `Sheet ${sheet.pageNo}: ${sheet.title} (looks like: ${sheet.kind}).
${sheet.scaleNote}
The first image is the whole sheet; the rest are close-up tiles.

TEXT ON THE SHEET (position: text)
${sheet.text}`;
}

export function assemblerUserText(
  facts: { pageNo: number; title: string; facts: unknown }[],
  hint: string,
) {
  return `${hint ? `Note from the tester: ${hint}\n\n` : ""}FACTS READ FROM EACH SHEET
${facts.map((f) => `### Sheet ${f.pageNo}: ${f.title}\n${JSON.stringify(f.facts)}`).join("\n\n")}`;
}
