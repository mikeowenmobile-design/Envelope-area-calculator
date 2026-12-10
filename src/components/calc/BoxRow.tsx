import { Trash2 } from "lucide-react";
import type { Box } from "@/lib/envelope/envelope";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { NumField, TextField } from "./NumField";

export function BoxRow({
  box,
  onChange,
  onDelete,
}: {
  box: Box;
  onChange: (b: Box) => void;
  onDelete: () => void;
}) {
  const set = (p: Partial<Box>) => onChange({ ...box, ...p });
  return (
    <div className="space-y-2 rounded-lg border bg-card p-3 shadow-sm">
      <div className="flex items-end gap-2">
        <TextField
          className="flex-1"
          label="Name"
          value={box.name}
          onChange={(v) => set({ name: v })}
        />
        <div className="w-36 space-y-1">
          <Label className="text-xs font-medium text-muted-foreground">Type</Label>
          <Select value={box.kind} onValueChange={(v) => set({ kind: v as Box["kind"] })}>
            <SelectTrigger className="h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="add">Add (dormer, bay)</SelectItem>
              <SelectItem value="remove">Cut out (recess, garage)</SelectItem>
              <SelectItem value="void">Void (no floor: stairwell, gallery)</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Button variant="ghost" size="icon" aria-label="Delete" onClick={onDelete}>
          <Trash2 className="size-4" />
        </Button>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <NumField label="X from" value={box.x0} onChange={(v) => set({ x0: v ?? 0 })} />
        <NumField label="Y from" value={box.y0} onChange={(v) => set({ y0: v ?? 0 })} />
        <NumField label="Height from" value={box.z0} onChange={(v) => set({ z0: v ?? 0 })} />
        <NumField label="X to" value={box.x1} onChange={(v) => set({ x1: v ?? 0 })} />
        <NumField label="Y to" value={box.y1} onChange={(v) => set({ y1: v ?? 0 })} />
        <NumField label="Height to" value={box.z1} onChange={(v) => set({ z1: v ?? 0 })} />
      </div>
      {box.note && (
        <p className="rounded-md border bg-muted/40 px-2.5 py-1.5 text-xs">
          <span className="font-medium">
            From the drawings{box.confidence ? ` (${box.confidence} confidence)` : ""}:{" "}
          </span>
          {box.note}
        </p>
      )}
      <p className="text-[11px] text-muted-foreground">
        {box.kind === "add"
          ? "Draw the box from the dormer front back into the main roof, up to the dormer ceiling. Only the part outside the wing counts."
          : box.kind === "void"
            ? "Draw the box over the open space on plan, spanning the floor level it has no floor on. It changes only the floor area."
            : "Draw the box over the space to take out, e.g. a recessed porch from below floor level up to its soffit."}
      </p>
    </div>
  );
}
