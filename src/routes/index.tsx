import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { FileDown, FolderOpen, Plus, Printer, RotateCcw, Save, Sparkles } from "lucide-react";
import { toast } from "sonner";

import type { Model, Result, Wing, Box, Storey } from "@/lib/envelope/envelope";
import { suggestChecks } from "@/lib/envelope/envelope";
import {
  blankJob,
  downloadJob,
  exampleJob,
  loadSaved,
  newBox,
  newId,
  newWing,
  readJobFile,
  save,
  type Job,
  type JobDetails,
} from "@/lib/envelope/job";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Toaster } from "@/components/ui/sonner";
import { NumField, TextField } from "@/components/calc/NumField";
import { WingCard } from "@/components/calc/WingCard";
import { BoxRow } from "@/components/calc/BoxRow";
import { PlanSketch, SectionSketch, wingColour } from "@/components/calc/Sketches";
import { CheckSheet, Headline, SapComparison } from "@/components/calc/Results";
import { PrintRecord } from "@/components/calc/PrintRecord";
import { DrawingReader } from "@/components/calc/DrawingReader";

/** The in-app AI drawing reader uses Lovable AI credits. Drawings are read in Claude instead, which
 *  produces a job file to open here. Set to true to bring the button back. */
const SHOW_DRAWING_READER = false;

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Envelope Area Calculator – ATTMA TSL1 / CIBSE TM23" },
      {
        name: "description",
        content:
          "Envelope area, floor area and volume for air tightness testing, measured to ATTMA TSL1 and CIBSE TM23, with a site check sheet.",
      },
      { property: "og:title", content: "Envelope Area Calculator" },
      {
        property: "og:description",
        content:
          "Envelope area, floor area and volume for air tightness testing to ATTMA TSL1 and CIBSE TM23.",
      },
    ],
  }),
  component: Index,
});

function Index() {
  const [job, setJob] = useState<Job>(() => exampleJob());
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const loaded = useRef(false);
  const [mounted, setMounted] = useState(false);
  const [readerOpen, setReaderOpen] = useState(false);
  const [readerFile, setReaderFile] = useState<File | null>(null);

  // load the last job from this browser
  useEffect(() => {
    const saved = loadSaved();
    if (saved) setJob(saved);
    loaded.current = true;
    setMounted(true);
  }, []);
  useEffect(() => {
    if (loaded.current) save(job);
  }, [job]);

  // recalculate when the geometry changes
  const modelKey = JSON.stringify(job.model);
  useEffect(() => {
    let cancelled = false;
    setBusy(true);
    const t = setTimeout(async () => {
      try {
        const { calculate } = await import("@/lib/envelope/envelope");
        const r = await calculate(job.model);
        if (!cancelled) {
          setResult(r);
          setError(null);
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : String(e));
          setResult(null);
        }
      } finally {
        if (!cancelled) setBusy(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelKey]);

  const checks = useMemo(() => suggestChecks(job.model), [modelKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const setModel = (m: Partial<Model>) => setJob((j) => ({ ...j, model: { ...j.model, ...m } }));
  const setDetails = (d: Partial<JobDetails>) =>
    setJob((j) => ({ ...j, details: { ...j.details, ...d } }));
  const setWing = (i: number, w: Wing) =>
    setModel({ wings: job.model.wings.map((x, k) => (k === i ? w : x)) });
  const setBox = (i: number, b: Box) =>
    setModel({ boxes: job.model.boxes.map((x, k) => (k === i ? b : x)) });
  const setStorey = (i: number, s: Storey) =>
    setModel({ storeys: job.model.storeys.map((x, k) => (k === i ? s : x)) });

  const openFile = async (file?: File) => {
    if (!file) return;
    if (/\.pdf$/i.test(file.name) || file.type === "application/pdf") {
      if (SHOW_DRAWING_READER) {
        setReaderFile(file);
        setReaderOpen(true);
      } else {
        toast.info("Drawings are read in Claude", {
          description:
            "Drop the drawing pack into the 'floor and envelope area calculator' project in Claude. It sends back a job file (.envelope.json) to open here.",
          duration: 10000,
        });
      }
      return;
    }
    try {
      setJob(await readJobFile(file));
      toast.success(`Opened ${file.name}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not open that file");
    }
  };

  if (!mounted)
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
        Loading the envelope calculator…
      </div>
    );

  return (
    <div
      className="min-h-screen bg-background"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        openFile(e.dataTransfer.files?.[0]);
      }}
    >
      <Toaster />
      <div className="print:hidden">
        <header className="border-b bg-card">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3">
            <div className="mr-auto">
              <h1 className="text-lg font-semibold leading-tight">Envelope Area Calculator</h1>
              <p className="text-xs text-muted-foreground">
                ATTMA TSL1 · CIBSE TM23:2022 · internal finished dimensions
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                if (confirm("Start a new job? Unsaved changes to this one will be lost."))
                  setJob(blankJob());
              }}
            >
              <Plus className="size-4" />
              New
            </Button>
            <Button variant="outline" size="sm" onClick={() => setJob(exampleJob())}>
              <RotateCcw className="size-4" />
              Plot 4 example
            </Button>
            {SHOW_DRAWING_READER && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setReaderFile(null);
                  setReaderOpen(true);
                }}
              >
                <Sparkles className="size-4" />
                Read drawings (PDF)
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
              <FolderOpen className="size-4" />
              Open
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json,.pdf"
              className="hidden"
              onChange={(e) => {
                openFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <Button variant="outline" size="sm" onClick={() => downloadJob(job)}>
              <Save className="size-4" />
              Save file
            </Button>
            <Button size="sm" onClick={() => window.print()}>
              <Printer className="size-4" />
              Print / PDF
            </Button>
          </div>
        </header>

        <main className="mx-auto grid max-w-7xl gap-6 px-4 py-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <section aria-label="Inputs" className="space-y-4">
            <Tabs defaultValue="wings">
              <TabsList className="grid w-full grid-cols-4">
                <TabsTrigger value="job">Job</TabsTrigger>
                <TabsTrigger value="storeys">Storeys</TabsTrigger>
                <TabsTrigger value="wings">Wings ({job.model.wings.length})</TabsTrigger>
                <TabsTrigger value="boxes">Add / cut ({job.model.boxes.length})</TabsTrigger>
              </TabsList>

              <TabsContent value="job" className="space-y-3 pt-2">
                <div className="grid grid-cols-2 gap-3">
                  <TextField
                    label="Site"
                    value={job.details.site}
                    onChange={(v) => setDetails({ site: v })}
                  />
                  <TextField
                    label="Plot"
                    value={job.details.plot}
                    onChange={(v) => setDetails({ plot: v })}
                  />
                  <TextField
                    className="col-span-2"
                    label="Address"
                    value={job.details.address}
                    onChange={(v) => setDetails({ address: v })}
                  />
                  <TextField
                    label="Client"
                    value={job.details.client}
                    onChange={(v) => setDetails({ client: v })}
                  />
                  <TextField
                    label="Prepared by"
                    value={job.details.preparedBy}
                    onChange={(v) => setDetails({ preparedBy: v })}
                  />
                  <TextField
                    className="col-span-2"
                    label="Drawings used (numbers and revisions)"
                    value={job.details.drawings}
                    onChange={(v) => setDetails({ drawings: v })}
                  />
                  <TextField
                    label="Date"
                    value={job.details.date}
                    onChange={(v) => setDetails({ date: v })}
                  />
                  <div className="space-y-1">
                    <Label className="text-xs font-medium text-muted-foreground">
                      Where the dimensions came from
                    </Label>
                    <Select
                      value={job.details.source}
                      onValueChange={(v) => setDetails({ source: v as JobDetails["source"] })}
                    >
                      <SelectTrigger className="h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="drawings">My calculation from drawings</SelectItem>
                        <SelectItem value="third-party">Third party (SAP assessor etc.)</SelectItem>
                        <SelectItem value="site">Measured on site</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="col-span-2 space-y-1">
                    <Label className="text-xs font-medium text-muted-foreground">
                      How the dimensions were taken
                    </Label>
                    <Textarea
                      rows={2}
                      value={job.details.sourceNote}
                      onChange={(e) => setDetails({ sourceNote: e.target.value })}
                    />
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  TM23 6.1(c): the report must say whether measurements came from a third party and
                  how they were checked on site.
                </p>
              </TabsContent>

              <TabsContent value="storeys" className="space-y-3 pt-2">
                <p className="text-sm text-muted-foreground">
                  Finished floor levels above the ground floor. Floor areas are measured just above
                  each level. Ceiling heights only feed the site check list.
                </p>
                {job.model.storeys.map((s, i) => (
                  <div key={i} className="grid grid-cols-[1fr_8rem_8rem_auto] items-end gap-2">
                    <TextField
                      label="Storey"
                      value={s.name}
                      onChange={(v) => setStorey(i, { ...s, name: v })}
                    />
                    <NumField
                      label="Floor level"
                      value={s.level}
                      onChange={(v) => setStorey(i, { ...s, level: v ?? 0 })}
                    />
                    <NumField
                      label="Floor to ceiling"
                      allowBlank
                      value={s.ceilingHeight ?? null}
                      onChange={(v) => setStorey(i, { ...s, ceilingHeight: v })}
                    />
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={job.model.storeys.length < 2}
                      onClick={() =>
                        setModel({ storeys: job.model.storeys.filter((_, k) => k !== i) })
                      }
                    >
                      Remove
                    </Button>
                  </div>
                ))}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setModel({
                      storeys: [
                        ...job.model.storeys,
                        {
                          name: `Storey ${job.model.storeys.length + 1}`,
                          level: (job.model.storeys.at(-1)?.level ?? 0) + 2650,
                          ceilingHeight: null,
                        },
                      ],
                    })
                  }
                >
                  <Plus className="size-4" />
                  Add storey
                </Button>
              </TabsContent>

              <TabsContent value="wings" className="space-y-3 pt-2">
                <p className="text-sm text-muted-foreground">
                  One rectangle per part of the house with the same roof section, measured to the
                  plasterboard. Positions are from any corner you choose as 0,0, with Y measured
                  downwards like the drawings. Wings that touch or overlap are joined automatically.
                </p>
                {job.model.wings.map((w, i) => (
                  <WingCard
                    key={w.id}
                    wing={w}
                    colour={wingColour(i)}
                    onChange={(nw) => setWing(i, nw)}
                    onDuplicate={() =>
                      setModel({
                        wings: [
                          ...job.model.wings,
                          { ...structuredClone(w), id: newId(), name: `${w.name} (copy)` },
                        ],
                      })
                    }
                    onDelete={() => setModel({ wings: job.model.wings.filter((_, k) => k !== i) })}
                  />
                ))}
                <Button
                  variant="outline"
                  onClick={() =>
                    setModel({ wings: [...job.model.wings, newWing(job.model.wings.length + 1)] })
                  }
                >
                  <Plus className="size-4" />
                  Add wing
                </Button>
              </TabsContent>

              <TabsContent value="boxes" className="space-y-3 pt-2">
                <p className="text-sm text-muted-foreground">
                  Dormers and bays are added; recessed porches, integral garages and other unheated
                  pockets are cut out. Heights are above the ground floor.
                </p>
                {job.model.boxes.map((b, i) => (
                  <BoxRow
                    key={b.id}
                    box={b}
                    onChange={(nb) => setBox(i, nb)}
                    onDelete={() => setModel({ boxes: job.model.boxes.filter((_, k) => k !== i) })}
                  />
                ))}
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    onClick={() =>
                      setModel({
                        boxes: [...job.model.boxes, newBox("add", job.model.boxes.length + 1)],
                      })
                    }
                  >
                    <Plus className="size-4" />
                    Add dormer / bay
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() =>
                      setModel({
                        boxes: [...job.model.boxes, newBox("remove", job.model.boxes.length + 1)],
                      })
                    }
                  >
                    <Plus className="size-4" />
                    Add cut-out
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() =>
                      setModel({
                        boxes: [...job.model.boxes, newBox("void", job.model.boxes.length + 1)],
                      })
                    }
                  >
                    <Plus className="size-4" />
                    Add void
                  </Button>
                </div>
              </TabsContent>
            </Tabs>
          </section>

          <section aria-label="Results" className="space-y-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Results</CardTitle>
                {error && <CardDescription className="text-destructive">{error}</CardDescription>}
              </CardHeader>
              <CardContent>
                <Headline result={result} busy={busy} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Plan</CardTitle>
              </CardHeader>
              <CardContent>
                <PlanSketch model={job.model} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Sections</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-2">
                {job.model.wings.map((w, i) => (
                  <SectionSketch
                    key={w.id}
                    wing={w}
                    colour={wingColour(i)}
                    storeys={job.model.storeys}
                  />
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Compare with the SAP figures</CardTitle>
                <CardDescription>
                  Type in the assessor's figures to see the difference.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <SapComparison details={job.details} result={result} onChange={setDetails} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Site check measurements</CardTitle>
                <CardDescription>
                  TSL1 2.2 needs at least two reference check points. Fill in what you measure on
                  site.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <CheckSheet
                  checks={checks}
                  measured={job.measured}
                  tolerance={job.details.checkTolerance}
                  onMeasured={(id, v) =>
                    setJob((j) => ({ ...j, measured: { ...j.measured, [id]: v } }))
                  }
                />
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <TextField
                    className="col-span-2"
                    label="Tape / laser used"
                    value={job.details.device}
                    onChange={(v) => setDetails({ device: v })}
                  />
                  <TextField
                    label="Serial no."
                    value={job.details.deviceSerial}
                    onChange={(v) => setDetails({ deviceSerial: v })}
                  />
                  <TextField
                    label="Calibrated"
                    value={job.details.deviceCalibration}
                    onChange={(v) => setDetails({ deviceCalibration: v })}
                  />
                  <NumField
                    label="Tolerance"
                    unit="%"
                    value={job.details.checkTolerance}
                    onChange={(v) => setDetails({ checkTolerance: v ?? 2 })}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-medium text-muted-foreground">Notes</Label>
                  <Textarea
                    rows={2}
                    value={job.details.notes}
                    onChange={(e) => setDetails({ notes: e.target.value })}
                  />
                </div>
              </CardContent>
            </Card>
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <FileDown className="size-3.5" />
              Print / PDF produces the calculation record and site check sheet. Choose "Save as PDF"
              in the print window.
            </p>
          </section>
        </main>
      </div>

      <DrawingReader
        open={readerOpen}
        onOpenChange={setReaderOpen}
        initialFile={readerFile}
        onLoad={(model, reading) => {
          setJob((j) => ({
            ...j,
            model,
            measured: {},
            aiReading: reading,
            details: {
              ...j.details,
              drawings: j.details.drawings || reading.file,
              source: "drawings",
              sourceNote: `Wings drafted by the AI drawing reader from ${reading.file} on ${reading.date}, then checked against the drawings by the tester.`,
            },
          }));
          toast.success("Draft loaded", {
            description: "Check each wing against the drawings before relying on it.",
          });
        }}
      />
      <PrintRecord job={job} result={result} checks={checks} />
    </div>
  );
}
