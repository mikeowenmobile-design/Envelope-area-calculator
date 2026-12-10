import { Copy, Trash2 } from "lucide-react";
import type { Wing, Side } from "@/lib/envelope/envelope";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { NumField, TextField } from "./NumField";
import { cn } from "@/lib/utils";

type Props = {
  wing: Wing;
  colour: string;
  onChange: (w: Wing) => void;
  onDuplicate: () => void;
  onDelete: () => void;
};

export function sideNames(w: Wing) {
  return w.ridgeAlong === "x"
    ? { a: "Top side (A)", b: "Bottom side (B)" }
    : { a: "Left side (A)", b: "Right side (B)" };
}

function SideFields({
  title,
  side,
  onChange,
}: {
  title: string;
  side: Side;
  onChange: (s: Side) => void;
}) {
  return (
    <div className="space-y-2 rounded-md border bg-muted/30 p-2.5">
      <p className="text-xs font-semibold">{title}</p>
      <div className="grid grid-cols-2 gap-2">
        <NumField
          label="Wall height"
          value={side.eaves}
          onChange={(v) => onChange({ ...side, eaves: v ?? 0 })}
          hint="Floor to where the wall meets the slope or ceiling"
        />
        <NumField
          label="Roof pitch"
          unit="°"
          allowBlank
          value={side.pitch}
          placeholder="none"
          onChange={(v) => onChange({ ...side, pitch: v })}
          hint="Blank = no slope on this side"
        />
      </div>
    </div>
  );
}

export function WingCard({ wing, colour, onChange, onDuplicate, onDelete }: Props) {
  const set = (p: Partial<Wing>) => onChange({ ...wing, ...p });
  const names = sideNames(wing);
  return (
    <div className="space-y-3 rounded-lg border bg-card p-3 shadow-sm">
      <div className="flex items-end gap-2">
        <span
          className="mb-2.5 size-3 shrink-0 rounded-sm"
          style={{ background: colour }}
          aria-hidden
        />
        <TextField
          className="flex-1"
          label="Name"
          value={wing.name}
          onChange={(v) => set({ name: v })}
        />
        <Button variant="ghost" size="icon" aria-label="Duplicate wing" onClick={onDuplicate}>
          <Copy className="size-4" />
        </Button>
        <Button variant="ghost" size="icon" aria-label="Delete wing" onClick={onDelete}>
          <Trash2 className="size-4" />
        </Button>
      </div>
      {wing.note && (
        <p
          className={cn(
            "rounded-md border px-2.5 py-1.5 text-xs",
            wing.confidence === "low"
              ? "border-destructive/40 bg-destructive/5"
              : wing.confidence === "medium"
                ? "border-amber-400/60 bg-amber-50"
                : "bg-muted/40",
          )}
        >
          <span className="font-medium">
            From the drawings{wing.confidence ? ` (${wing.confidence} confidence)` : ""}:{" "}
          </span>
          {wing.note}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <div className="col-span-2 space-y-1 sm:col-span-1">
          <Label className="text-xs font-medium text-muted-foreground">Ridge runs</Label>
          <Select
            value={wing.ridgeAlong}
            onValueChange={(v) => set({ ridgeAlong: v as Wing["ridgeAlong"] })}
          >
            <SelectTrigger className="h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="x">Left – right on plan</SelectItem>
              <SelectItem value="y">Up – down on plan</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <NumField
          label="Length (along ridge)"
          value={wing.length}
          onChange={(v) => set({ length: v ?? 0 })}
        />
        <NumField
          label="Width (wall to wall)"
          value={wing.width}
          onChange={(v) => set({ width: v ?? 0 })}
        />
        <NumField
          label="Position X (left edge)"
          value={wing.x}
          onChange={(v) => set({ x: v ?? 0 })}
        />
        <NumField
          label="Position Y (top edge)"
          value={wing.y}
          onChange={(v) => set({ y: v ?? 0 })}
        />
        <NumField
          label="Flat ceiling height"
          allowBlank
          value={wing.ceiling}
          placeholder="vaulted"
          onChange={(v) => set({ ceiling: v })}
          hint="Above ground floor. Blank = vaulted to apex"
        />
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {(["endA", "endB"] as const).map((k) => {
          const end = wing[k];
          const label =
            k === "endA"
              ? "Hipped end at the start of the ridge"
              : "Hipped end at the end of the ridge";
          return (
            <div key={k} className="space-y-2">
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={!!end}
                  onCheckedChange={(c) =>
                    set({
                      [k]:
                        c === true
                          ? { eaves: wing.sideA.eaves, pitch: wing.sideA.pitch ?? 45 }
                          : null,
                    })
                  }
                />
                {label}
              </label>
              {end && (
                <SideFields
                  title={k === "endA" ? "Start end (A)" : "Finish end (B)"}
                  side={end}
                  onChange={(s) => set({ [k]: s })}
                />
              )}
            </div>
          );
        })}
      </div>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox
          checked={!!wing.singleStorey}
          onCheckedChange={(c) => set({ singleStorey: c === true })}
        />
        Single storey (vaulted or double-height: no first floor in this wing)
      </label>
      <div className="grid gap-2 sm:grid-cols-2">
        <SideFields title={names.a} side={wing.sideA} onChange={(s) => set({ sideA: s })} />
        <SideFields title={names.b} side={wing.sideB} onChange={(s) => set({ sideB: s })} />
      </div>
    </div>
  );
}
