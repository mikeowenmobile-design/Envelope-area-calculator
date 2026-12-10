import type { Result, CheckPoint } from "@/lib/envelope/envelope";
import type { Job } from "@/lib/envelope/job";
import { PlanSketch, SectionSketch, wingColour } from "./Sketches";
import { CheckSheet, f2 } from "./Results";
import { sideNames } from "./WingCard";

const mm = (n: number | null | undefined) =>
  n == null ? "—" : Math.round(n).toLocaleString("en-GB");
const SOURCE = {
  drawings: "Calculated by the tester from dimensioned drawings",
  "third-party": "Supplied by a third party (e.g. SAP assessor) and validated by the tester",
  site: "Measured on site by the tester",
} as const;

/** The printable calculation record. Hidden on screen; the browser's "Save as PDF" turns it into the PDF. */
export function PrintRecord({
  job,
  result,
  checks,
}: {
  job: Job;
  result: Result | null;
  checks: CheckPoint[];
}) {
  const d = job.details;
  const { model } = job;
  return (
    <article className="print-record hidden text-[10.5pt] leading-snug text-black print:block">
      <header className="mb-4 border-b-2 border-black pb-2">
        <h1 className="text-xl font-bold">Envelope area and floor area calculation</h1>
        <p>ATTMA TSL1 Issue 4 (section 2) and CIBSE TM23:2022 (sections 2.2 and 4.2.1)</p>
      </header>

      <table className="mb-4 w-full border-collapse text-left [&_td]:border [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:bg-gray-100 [&_th]:px-2 [&_th]:py-1 [&_th]:w-40">
        <tbody>
          <tr>
            <th>Site / plot</th>
            <td>{[d.site, d.plot].filter(Boolean).join(", ") || "—"}</td>
          </tr>
          <tr>
            <th>Address</th>
            <td>{d.address || "—"}</td>
          </tr>
          <tr>
            <th>Client</th>
            <td>{d.client || "—"}</td>
          </tr>
          <tr>
            <th>Drawings used</th>
            <td>{d.drawings || "—"}</td>
          </tr>
          <tr>
            <th>Source of dimensions</th>
            <td>
              {SOURCE[d.source]}
              {d.sourceNote ? `. ${d.sourceNote}` : ""}
            </td>
          </tr>
          <tr>
            <th>Prepared by / date</th>
            <td>
              {d.preparedBy || "—"} · {d.date}
            </td>
          </tr>
        </tbody>
      </table>

      <h2 className="mb-1 text-base font-bold">Results</h2>
      {result ? (
        <table className="mb-2 w-full border-collapse [&_td]:border [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:bg-gray-100 [&_th]:px-2 [&_th]:py-1 [&_th]:text-left">
          <tbody>
            <tr>
              <th>
                Envelope area (A<sub>E</sub>)
              </th>
              <td className="text-right font-bold">{f2(result.envelopeArea)} m²</td>
              <td>
                {d.sapEnvelope
                  ? `SAP: ${f2(d.sapEnvelope)} m² (${(((result.envelopeArea - d.sapEnvelope) / d.sapEnvelope) * 100).toFixed(1)}%)`
                  : ""}
              </td>
            </tr>
            <tr>
              <th>Volume (V)</th>
              <td className="text-right font-bold">{f2(result.volume)} m³</td>
              <td>{d.sapVolume ? `SAP: ${f2(d.sapVolume)} m³` : ""}</td>
            </tr>
            {result.floorAreas.map((f, i) => (
              <tr key={f.name}>
                <th>{f.name} area</th>
                <td className="text-right">{f2(f.area)} m²</td>
                <td>{i === 0 && d.sapFloor ? `SAP: ${f2(d.sapFloor)} m²` : ""}</td>
              </tr>
            ))}
            <tr>
              <th>Total floor area</th>
              <td className="text-right">{f2(result.totalFloorArea)} m²</td>
              <td />
            </tr>
            <tr>
              <th>Envelope split</th>
              <td colSpan={2}>
                Floors {f2(result.split.floors)} m² · walls {f2(result.split.walls)} m² · ceilings
                and roof {f2(result.split.ceilings)} m²
              </td>
            </tr>
          </tbody>
        </table>
      ) : (
        <p>No result.</p>
      )}

      <h2 className="mb-1 mt-4 text-base font-bold">Method</h2>
      <ul className="mb-3 list-disc pl-5">
        <li>
          Measured to the internal finished faces of the elements bordering the heated volume;
          surfaces taken as flat.
        </li>
        <li>
          Envelope = walls + ceilings / roof + lowest floor, with no deductions at internal wall,
          floor or ceiling junctions (TM23 2.2).
        </li>
        <li>
          Floor zones between heated storeys included; roof voids, garages and other unheated spaces
          excluded.
        </li>
        <li>
          Each wing is modelled as its plan rectangle extruded with its cross-section; wings are
          joined and additions/cut-outs applied; the envelope is the surface area of the joined
          solid.
        </li>
        <li>
          Floor areas are plan areas just above each storey's floor level, to the envelope line.
        </li>
      </ul>

      <h2 className="mb-1 text-base font-bold">
        Inputs (mm, heights above ground floor finished level)
      </h2>
      <table className="mb-2 w-full border-collapse text-[9pt] [&_td]:border [&_td]:px-1.5 [&_td]:py-0.5 [&_td]:text-right [&_th]:border [&_th]:bg-gray-100 [&_th]:px-1.5 [&_th]:py-0.5">
        <thead>
          <tr>
            <th className="text-left">Wing</th>
            <th>Ridge</th>
            <th>X</th>
            <th>Y</th>
            <th>Length</th>
            <th>Width</th>
            <th>Side A wall / pitch</th>
            <th>Side B wall / pitch</th>
            <th>Flat ceiling</th>
            <th>Section m²</th>
          </tr>
        </thead>
        <tbody>
          {model.wings.map((w) => {
            const p = result?.wingProfiles.find((x) => x.id === w.id);
            const s = sideNames(w);
            return (
              <tr key={w.id}>
                <td className="!text-left">{w.name}</td>
                <td>{w.ridgeAlong === "x" ? "left–right" : "up–down"}</td>
                <td>{mm(w.x)}</td>
                <td>{mm(w.y)}</td>
                <td>{mm(w.length)}</td>
                <td>{mm(w.width)}</td>
                <td title={s.a}>
                  {mm(p?.wallA ?? w.sideA.eaves)} /{" "}
                  {w.sideA.pitch == null ? "—" : `${w.sideA.pitch}°`}
                </td>
                <td title={s.b}>
                  {mm(p?.wallB ?? w.sideB.eaves)} /{" "}
                  {w.sideB.pitch == null ? "—" : `${w.sideB.pitch}°`}
                </td>
                <td>{w.ceiling == null ? "vaulted" : mm(w.ceiling)}</td>
                <td>{p ? p.profileArea.toFixed(3) : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mb-2 text-[9pt]">
        Storeys:{" "}
        {model.storeys
          .map(
            (s) =>
              `${s.name} at ${mm(s.level)}${s.ceilingHeight ? ` (ceiling ${mm(s.ceilingHeight)})` : ""}`,
          )
          .join("; ")}
        .
      </p>
      {model.boxes.length > 0 && (
        <table className="mb-3 w-full border-collapse text-[9pt] [&_td]:border [&_td]:px-1.5 [&_td]:py-0.5 [&_td]:text-right [&_th]:border [&_th]:bg-gray-100 [&_th]:px-1.5 [&_th]:py-0.5">
          <thead>
            <tr>
              <th className="text-left">Addition / cut-out</th>
              <th>Type</th>
              <th>X</th>
              <th>Y</th>
              <th>Height</th>
            </tr>
          </thead>
          <tbody>
            {model.boxes.map((b) => (
              <tr key={b.id}>
                <td className="!text-left">{b.name}</td>
                <td>
                  {b.kind === "add" ? "added" : b.kind === "void" ? "void (no floor)" : "cut out"}
                </td>
                <td>
                  {mm(b.x0)} – {mm(b.x1)}
                </td>
                <td>
                  {mm(b.y0)} – {mm(b.y1)}
                </td>
                <td>
                  {mm(b.z0)} – {mm(b.z1)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {job.aiReading && (
        <section className="mb-3 break-inside-avoid text-[9pt]">
          <h2 className="mb-1 text-base font-bold">Drawing reader notes</h2>
          <p>
            Wings drafted by AI from {job.aiReading.file} (
            {job.aiReading.sheets.map((s) => s.title).join(", ")}) on {job.aiReading.date}, then
            checked by the tester against the drawings.
          </p>
          {[
            ["Assumptions", job.aiReading.assumptions],
            ["Questions raised", job.aiReading.questions],
            ["Left outside the envelope", job.aiReading.excluded],
          ].map(([t, items]) =>
            (items as string[]).length ? (
              <div key={t as string}>
                <p className="mt-1 font-semibold">{t as string}</p>
                <ul className="list-disc pl-5">
                  {(items as string[]).map((i) => (
                    <li key={i}>{i}</li>
                  ))}
                </ul>
              </div>
            ) : null,
          )}
        </section>
      )}

      <section className="break-inside-avoid">
        <h2 className="mb-1 text-base font-bold">Plan sketch</h2>
        <div className="mx-auto max-w-[150mm]">
          <PlanSketch model={model} />
        </div>
      </section>
      <section className="mt-3 break-inside-avoid">
        <h2 className="mb-1 text-base font-bold">Sections</h2>
        <div className="grid grid-cols-3 gap-4">
          {model.wings.map((w, i) => (
            <SectionSketch key={w.id} wing={w} colour={wingColour(i)} storeys={model.storeys} />
          ))}
        </div>
      </section>

      <section className="mt-4 break-before-page">
        <h2 className="mb-1 text-base font-bold">
          Site check measurements (TSL1 2.2: at least two reference check points)
        </h2>
        <CheckSheet checks={checks} measured={job.measured} tolerance={d.checkTolerance} compact />
        <table className="mt-3 w-full border-collapse [&_td]:border [&_td]:px-2 [&_td]:py-1.5 [&_th]:border [&_th]:bg-gray-100 [&_th]:px-2 [&_th]:py-1.5 [&_th]:w-48 [&_th]:text-left">
          <tbody>
            <tr>
              <th>Measuring device</th>
              <td>{d.device || " "}</td>
            </tr>
            <tr>
              <th>Serial number</th>
              <td>{d.deviceSerial || " "}</td>
            </tr>
            <tr>
              <th>Calibration date (TM23 Table 2)</th>
              <td>{d.deviceCalibration || " "}</td>
            </tr>
            <tr>
              <th>Agreed tolerance</th>
              <td>±{d.checkTolerance}%</td>
            </tr>
            <tr>
              <th>Checked by / date</th>
              <td>&nbsp;</td>
            </tr>
            <tr>
              <th>Notes</th>
              <td>{d.notes || " "}</td>
            </tr>
          </tbody>
        </table>
      </section>
    </article>
  );
}
