import { useEffect, useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type Props = {
  label: string;
  value: number | null | undefined;
  onChange: (v: number | null) => void;
  unit?: string;
  allowBlank?: boolean;
  placeholder?: string;
  hint?: string;
  className?: string;
  step?: number;
};

/** Number input that lets people type freely (blank, decimals) and only commits valid numbers. */
export function NumField({
  label,
  value,
  onChange,
  unit = "mm",
  allowBlank,
  placeholder,
  hint,
  className,
  step,
}: Props) {
  const id = useId();
  const [text, setText] = useState(value == null ? "" : String(value));
  useEffect(() => {
    const parsed = text.trim() === "" ? null : Number(text.replace(/,/g, ""));
    if (parsed !== value) setText(value == null ? "" : String(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  const parsed = text.trim() === "" ? null : Number(text.replace(/,/g, ""));
  const invalid = (parsed === null && !allowBlank) || (parsed !== null && !Number.isFinite(parsed));
  return (
    <div className={cn("space-y-1", className)}>
      <Label htmlFor={id} className="text-xs font-medium text-muted-foreground">
        {label}
      </Label>
      <div className="relative">
        <Input
          id={id}
          inputMode="decimal"
          step={step}
          value={text}
          placeholder={placeholder}
          aria-invalid={invalid}
          className={cn("h-9 pr-10 tabular-nums", invalid && "border-destructive")}
          onChange={(e) => {
            setText(e.target.value);
            const t = e.target.value.trim();
            if (t === "") {
              if (allowBlank) onChange(null);
              return;
            }
            const n = Number(t.replace(/,/g, ""));
            if (Number.isFinite(n)) onChange(n);
          }}
        />
        {unit && (
          <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
            {unit}
          </span>
        )}
      </div>
      {hint && <p className="text-[11px] leading-tight text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function TextField({
  label,
  value,
  onChange,
  placeholder,
  className,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={cn("space-y-1", className)}>
      <Label htmlFor={id} className="text-xs font-medium text-muted-foreground">
        {label}
      </Label>
      <Input
        id={id}
        className="h-9"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
