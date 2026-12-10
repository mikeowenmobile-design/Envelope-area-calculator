import { useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, FileText, Loader2, Sparkles, Upload } from "lucide-react";
import type { PDFDocumentProxy } from "pdfjs-dist";

import type { Model, Result } from "@/lib/envelope/envelope";
import type { AiReading } from "@/lib/envelope/job";
import type { PageInfo, SheetKind } from "@/lib/drawings/pdf";
import { AssembledSchema, toModel } from "@/lib/drawings/schema";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { f2 } from "./Results";
import { cn } from "@/lib/utils";

type Stage = "pick" | "loading" | "choose" | "reading" | "review" | "error";
type SheetStatus = {
  pageNo: number;
  title: string;
  state: "waiting" | "reading" | "done" | "failed";
  message?: string;
  factsJson?: string;
};

const KIND_LABEL: Record<SheetKind, string> = {
  blockwork: "Blockwork / setting-out",
  foundations: "Foundations",
  "ground-floor": "Ground floor plan",
  "first-floor": "First floor plan",
  "second-floor": "Second floor / loft plan",
  roof: "Roof plan",
  sections: "Sections",
  elevations: "Elevations",
  notes: "Construction notes",
  details: "Details",
  other: "Other",
};

const friendly = (e: unknown) => {
  const m = e instanceof Error ? e.message : String(e);
  if (m.includes("AI_NOT_CONNECTED"))
    return "The AI connection has not been set up in Lovable yet, so the drawings cannot be read. Everything else is ready.";
  if (/402/.test(m)) return "Lovable says the AI credit has run out (402).";
  if (/429/.test(m)) return "Too many AI requests at once (429). Wait a minute and try again.";
  return m;
};

export function DrawingReader({
  open,
  onOpenChange,
  initialFile,
  onLoad,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  initialFile: File | null;
  onLoad: (model: Model, reading: AiReading) => void;
}) {
  const [stage, setStage] = useState<Stage>("pick");
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState<PageInfo[]>([]);
  const [chosen, setChosen] = useState<Set<number>>(new Set());
  const [hint, setHint] = useState("");
  const [sheets, setSheets] = useState<SheetStatus[]>([]);
  const [phase, setPhase] = useState("");
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<{
    model: Model;
    reading: AiReading;
    result: Result | null;
  } | null>(null);
  const docRef = useRef<PDFDocumentProxy | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const reset = () => {
    setStage("pick");
    setFile(null);
    setPages([]);
    setSheets([]);
    setDraft(null);
    setError("");
    docRef.current = null;
  };

  const load = async (f: File) => {
    reset();
    setFile(f);
    setStage("loading");
    try {
      const { openPdf, listPages } = await import("@/lib/drawings/pdf");
      const doc = await openPdf(f);
      docRef.current = doc;
      const list = await listPages(doc);
      setPages(list);
      setChosen(new Set(list.filter((p) => p.recommended).map((p) => p.pageNo)));
      setStage("choose");
    } catch (e) {
      setError(`Could not open that PDF: ${friendly(e)}`);
      setStage("error");
    }
  };

  useEffect(() => {
    if (open && initialFile) void load(initialFile);
  }, [open, initialFile]); // eslint-disable-line react-hooks/exhaustive-deps

  const imagesToSend = pages
    .filter((p) => chosen.has(p.pageNo))
    .reduce((n, p) => n + (p.kind === "notes" ? 1 : 7), 0);

  const read = async () => {
    const doc = docRef.current;
    if (!doc || !file) return;
    const picked = pages.filter((p) => chosen.has(p.pageNo));
    const status: SheetStatus[] = picked.map((p) => ({
      pageNo: p.pageNo,
      title: p.title,
      state: "waiting",
    }));
    setSheets(status);
    setStage("reading");
    setPhase("Reading each sheet");
    const update = (pageNo: number, s: Partial<SheetStatus>) =>
      setSheets((all) => all.map((x) => (x.pageNo === pageNo ? { ...x, ...s } : x)));
    try {
      const { prepareSheet } = await import("@/lib/drawings/pdf");
      const { readSheet, assembleModel } = await import("@/lib/drawings/drawings.functions");
      const results: { pageNo: number; title: string; facts: unknown }[] = [];
      const failed: string[] = [];
      const queue = [...picked];
      let fatal: unknown = null;
      const worker = async () => {
        for (let p = queue.shift(); p && !fatal; p = queue.shift()) {
          update(p.pageNo, { state: "reading" });
          try {
            const prepared = await prepareSheet(doc, p);
            const r = await readSheet({ data: prepared });
            results.push({ pageNo: r.pageNo, title: r.title, facts: JSON.parse(r.factsJson) });
            update(p.pageNo, { state: "done", factsJson: r.factsJson });
          } catch (e) {
            update(p.pageNo, { state: "failed", message: friendly(e) });
            failed.push(`Sheet ${p.pageNo} (${p.title}) could not be read: ${friendly(e)}`);
            if (String(e).includes("AI_NOT_CONNECTED") || /40[12]/.test(String(e))) fatal = e;
          }
        }
      };
      await Promise.all([worker(), worker(), worker()]);
      if (fatal) throw fatal;
      if (!results.length) throw new Error(`No sheet could be read. ${failed.join(" ")}`);
      setPhase("Putting the house together");
      results.sort((a, b) => a.pageNo - b.pageNo);
      const { json } = await assembleModel({ data: { hint, sheets: results } });
      const parsed = AssembledSchema.safeParse(JSON.parse(json));
      if (!parsed.success)
        throw new Error(
          (failed.length ? `${failed.join(" ")} ` : "") +
            `The AI could not build the house from what it read (${parsed.error.issues[0]?.message ?? "unexpected answer"}). Tick more sheets, such as the base layout, and try again.`,
        );
      const { model, problems } = toModel(parsed.data);
      problems.unshift(...failed);
      let result: Result | null = null;
      try {
        const { calculate } = await import("@/lib/envelope/envelope");
        result = await calculate(model);
      } catch (e) {
        problems.push(`The calculation failed on this draft: ${friendly(e)}`);
      }
      setDraft({
        model,
        result,
        reading: {
          file: file.name,
          date: new Date().toISOString().slice(0, 10),
          sheets: results.map((r) => ({ pageNo: r.pageNo, title: r.title })),
          assumptions: parsed.data.assumptions,
          questions: parsed.data.questionsForTester,
          excluded: parsed.data.excluded,
          problems,
        },
      });
      setStage("review");
    } catch (e) {
      setError(friendly(e));
      setStage("error");
    }
  };

  const done = sheets.filter((s) => s.state === "done" || s.state === "failed").length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="size-5 text-primary" />
            Read a drawing pack
          </DialogTitle>
          <DialogDescription>
            The AI reads the plans, sections and notes and drafts the wings. You then check every
            figure against the drawings before using the result.
          </DialogDescription>
        </DialogHeader>

        {stage === "pick" && (
          <button
            type="button"
            className="flex h-48 w-full flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed text-muted-foreground hover:border-primary hover:text-primary"
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files?.[0];
              if (f) void load(f);
            }}
          >
            <Upload className="size-8" />
            <span className="font-medium">
              Drop the PDF drawing pack here, or click to choose it
            </span>
            <span className="text-xs">Nothing is sent until you press "Read drawings"</span>
          </button>
        )}
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void load(f);
            e.target.value = "";
          }}
        />

        {stage === "loading" && (
          <p className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            Opening {file?.name}…
          </p>
        )}

        {stage === "choose" && (
          <div className="space-y-3">
            <p className="text-sm">
              <FileText className="mr-1 inline size-4" />
              {file?.name} — {pages.length} sheets. Tick the sheets to read. Plans, sections,
              blockwork and construction notes are ticked for you; add elevations if there are
              dormers.
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {pages.map((p) => {
                const on = chosen.has(p.pageNo);
                return (
                  <label
                    key={p.pageNo}
                    className={cn(
                      "cursor-pointer space-y-1 rounded-lg border p-2 text-xs",
                      on ? "border-primary bg-primary/5" : "opacity-70",
                    )}
                  >
                    <div className="flex items-start gap-2">
                      <Checkbox
                        checked={on}
                        onCheckedChange={(v) =>
                          setChosen((s) => {
                            const n = new Set(s);
                            if (v) n.add(p.pageNo);
                            else n.delete(p.pageNo);
                            return n;
                          })
                        }
                      />
                      <span className="font-medium leading-tight">
                        {p.pageNo}. {p.title}
                      </span>
                    </div>
                    <img src={p.thumbnail} alt="" className="w-full rounded border bg-white" />
                    <span className="text-muted-foreground">
                      {KIND_LABEL[p.kind]}
                      {p.scale ? ` · 1:${p.scale}` : " · scale not found"}
                    </span>
                  </label>
                );
              })}
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">
                Anything the AI should know (optional)
              </Label>
              <Textarea
                rows={2}
                value={hint}
                placeholder="e.g. the garage is unheated; the garden room is heated"
                onChange={(e) => setHint(e.target.value)}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              {chosen.size} sheets, about {imagesToSend} images. Each read uses some of your Lovable
              AI allowance.
            </p>
          </div>
        )}

        {stage === "reading" && (
          <div className="space-y-3">
            <p className="flex items-center gap-2 text-sm">
              <Loader2 className="size-4 animate-spin" />
              {phase}… this can take a minute or two.
            </p>
            <Progress value={(done / Math.max(sheets.length, 1)) * 100} />
            <ul className="space-y-1 text-sm">
              {sheets.map((s) => (
                <li key={s.pageNo} className="flex items-center gap-2">
                  {s.state === "done" ? (
                    <CheckCircle2 className="size-4 text-primary" />
                  ) : s.state === "failed" ? (
                    <AlertTriangle className="size-4 text-destructive" />
                  ) : s.state === "reading" ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <span className="size-4" />
                  )}
                  <span>
                    {s.pageNo}. {s.title}
                  </span>
                  {s.message && <span className="text-xs text-destructive">{s.message}</span>}
                </li>
              ))}
            </ul>
          </div>
        )}

        {stage === "error" && (
          <div className="space-y-2 rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm">
            <p className="flex items-center gap-2 font-medium text-destructive">
              <AlertTriangle className="size-4" />
              The drawings could not be read
            </p>
            <p>{error}</p>
          </div>
        )}

        {stage === "review" && draft && (
          <div className="space-y-4 text-sm">
            <div className="rounded-lg border border-amber-400/60 bg-amber-50 p-3 text-amber-900">
              <p className="font-medium">This is an AI draft, not a checked calculation.</p>
              <p>
                Check every wing against the drawings (each one shows the figures it used) before
                you rely on the result.
              </p>
            </div>
            {draft.result && (
              <p>
                Draft result: envelope <b>{f2(draft.result.envelopeArea)} m²</b>, volume{" "}
                {f2(draft.result.volume)} m³, total floor area {f2(draft.result.totalFloorArea)} m².
              </p>
            )}
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b text-left">
                  <th className="py-1">Wing / box</th>
                  <th>Size (mm)</th>
                  <th>Sure?</th>
                  <th>Figures used</th>
                </tr>
              </thead>
              <tbody>
                {draft.model.wings.map((w) => (
                  <tr key={w.id} className="border-b align-top">
                    <td className="py-1 pr-2 font-medium">{w.name}</td>
                    <td className="pr-2 tabular-nums">
                      {Math.round(w.length).toLocaleString("en-GB")} ×{" "}
                      {Math.round(w.width).toLocaleString("en-GB")}
                    </td>
                    <td
                      className={cn(
                        "pr-2",
                        w.confidence === "low" && "text-destructive",
                        w.confidence === "medium" && "text-amber-700",
                      )}
                    >
                      {w.confidence}
                    </td>
                    <td className="text-muted-foreground">{w.note}</td>
                  </tr>
                ))}
                {draft.model.boxes.map((b) => (
                  <tr key={b.id} className="border-b align-top">
                    <td className="py-1 pr-2 font-medium">
                      {b.name} ({b.kind === "add" ? "added" : "cut out"})
                    </td>
                    <td className="pr-2 tabular-nums">
                      {Math.round(b.x1 - b.x0).toLocaleString("en-GB")} ×{" "}
                      {Math.round(b.y1 - b.y0).toLocaleString("en-GB")}
                    </td>
                    <td className="pr-2">{b.confidence}</td>
                    <td className="text-muted-foreground">{b.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <NoteList
              title="Problems found in the draft"
              items={draft.reading.problems}
              tone="bad"
            />
            <NoteList
              title="Questions to check on site or with the designer"
              items={draft.reading.questions}
            />
            <NoteList title="Assumptions the AI made" items={draft.reading.assumptions} />
            <NoteList title="Left outside the envelope" items={draft.reading.excluded} />
          </div>
        )}

        <DialogFooter className="gap-2">
          {stage !== "pick" && stage !== "reading" && (
            <Button variant="ghost" onClick={reset}>
              Choose another PDF
            </Button>
          )}
          {stage === "choose" && (
            <Button disabled={chosen.size === 0} onClick={() => void read()}>
              <Sparkles className="size-4" />
              Read drawings
            </Button>
          )}
          {stage === "review" && draft && (
            <Button
              onClick={() => {
                onLoad(draft.model, draft.reading);
                onOpenChange(false);
                reset();
              }}
            >
              Load into the calculator
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function NoteList({ title, items, tone }: { title: string; items: string[]; tone?: "bad" }) {
  if (!items.length) return null;
  return (
    <div>
      <p className={cn("font-medium", tone === "bad" && "text-destructive")}>{title}</p>
      <ul className="list-disc space-y-0.5 pl-5 text-muted-foreground">
        {items.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ul>
    </div>
  );
}
