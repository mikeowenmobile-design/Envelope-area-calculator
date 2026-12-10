import type { Result, CheckPoint } from "@/lib/envelope/envelope";
import type { JobDetails } from "@/lib/envelope/job";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { NumField } from "./NumField";
import { cn } from "@/lib/utils";

export const f2 = (n: number) =>
  n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = (mine: number, theirs: number) => ((mine - theirs) / theirs) * 100;

export function Headline({ result, busy }: { result: Result | null; busy: boolean }) {
  if (!result)
    return (
      <p className="text-sm text-muted-foreground">
        {busy ? "Calculating…" : "Enter the wings to see the results."}
      </p>
    );
  return (
    <div className={cn("space-y-3 transition-opacity", busy && "opacity-60")}>
      <div className="grid grid-cols-2 gap-3">
        <Stat label="Envelope area" value={`${f2(result.envelopeArea)} m²`} strong />
        <Stat label="Volume" value={`${f2(result.volume)} m³`} />
        <Stat label="Total floor area" value={`${f2(result.totalFloorArea)} m²`} />
        {result.floorAreas.map((f) => (
          <Stat key={f.name} label={f.name} value={`${f2(f.area)} m²`} />
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        Envelope made up of floors {f2(result.split.floors)} m², walls {f2(result.split.walls)} m²,
        ceilings and roof {f2(result.split.ceilings)} m².
      </p>
      {result.warnings.map((w) => (
        <p key={w} className="text-xs text-destructive">
          {w}
        </p>
      ))}
    </div>
  );
}

function Stat({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div
      className={cn("rounded-lg border p-3", strong && "col-span-2 border-primary/40 bg-primary/5")}
    >
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn("tabular-nums font-semibold", strong ? "text-3xl text-primary" : "text-lg")}>
        {value}
      </p>
    </div>
  );
}

export function SapComparison({
  details,
  result,
  onChange,
}: {
  details: JobDetails;
  result: Result | null;
  onChange: (d: Partial<JobDetails>) => void;
}) {
  const rows: {
    label: string;
    mine: number | undefined;
    theirs: number | null;
    key: "sapEnvelope" | "sapFloor" | "sapVolume";
    unit: string;
  }[] = [
    {
      label: "Envelope area",
      mine: result?.envelopeArea,
      theirs: details.sapEnvelope,
      key: "sapEnvelope",
      unit: "m²",
    },
    {
      label: "Ground floor area",
      mine: result?.floorAreas[0]?.area,
      theirs: details.sapFloor,
      key: "sapFloor",
      unit: "m²",
    },
    {
      label: "Volume",
      mine: result?.volume,
      theirs: details.sapVolume,
      key: "sapVolume",
      unit: "m³",
    },
  ];
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-2">
        {rows.map((r) => (
          <NumField
            key={r.key}
            label={`SAP ${r.label.toLowerCase()}`}
            unit={r.unit}
            allowBlank
            value={r.theirs}
            onChange={(v) => onChange({ [r.key]: v })}
          />
        ))}
      </div>
      <ul className="space-y-1 text-sm">
        {rows
          .filter((r) => r.theirs && r.mine != null)
          .map((r) => {
            const d = pct(r.mine!, r.theirs!);
            return (
              <li key={r.key} className="flex justify-between tabular-nums">
                <span>
                  {r.label}: {f2(r.mine!)} vs {f2(r.theirs!)} {r.unit}
                </span>
                <span
                  className={cn(
                    "font-medium",
                    Math.abs(d) > 3 ? "text-destructive" : "text-primary",
                  )}
                >
                  {d > 0 ? "+" : ""}
                  {d.toFixed(1)}%
                </span>
              </li>
            );
          })}
      </ul>
    </div>
  );
}

export function CheckSheet({
  checks,
  measured,
  tolerance,
  onMeasured,
  compact,
}: {
  checks: CheckPoint[];
  measured: Record<string, number | null>;
  tolerance: number;
  onMeasured?: (id: string, v: number | null) => void;
  compact?: boolean;
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Check point</TableHead>
          <TableHead className="text-right">Drawing (mm)</TableHead>
          <TableHead className="text-right">On site (mm)</TableHead>
          <TableHead className="text-right">Difference</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {checks.map((c) => {
          const m = measured[c.id];
          const d = m ? ((m - c.drawing) / c.drawing) * 100 : null;
          return (
            <TableRow key={c.id}>
              <TableCell className="text-sm">{c.what}</TableCell>
              <TableCell className="text-right tabular-nums">
                {c.drawing.toLocaleString("en-GB")}
              </TableCell>
              <TableCell className="w-32 text-right">
                {onMeasured && !compact ? (
                  <NumField
                    label=""
                    unit=""
                    allowBlank
                    value={m ?? null}
                    onChange={(v) => onMeasured(c.id, v)}
                    className="[&_label]:sr-only"
                  />
                ) : (
                  <span className="inline-block min-w-24 border-b border-dashed border-muted-foreground/60 tabular-nums">
                    {m ? m.toLocaleString("en-GB") : " "}
                  </span>
                )}
              </TableCell>
              <TableCell
                className={cn(
                  "text-right tabular-nums",
                  d != null &&
                    (Math.abs(d) > tolerance ? "text-destructive font-medium" : "text-primary"),
                )}
              >
                {d == null
                  ? compact
                    ? " "
                    : "—"
                  : `${d > 0 ? "+" : ""}${d.toFixed(1)}% ${Math.abs(d) > tolerance ? "✗" : "✓"}`}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
