import type { Model, Wing, Box } from "./envelope";
import { plot4 } from "./plot4";

export type JobDetails = {
  site: string;
  plot: string;
  address: string;
  client: string;
  drawings: string;
  preparedBy: string;
  date: string;
  /** where the dimensions came from (TM23 6.1 c) */
  source: "drawings" | "third-party" | "site";
  sourceNote: string;
  sapEnvelope: number | null;
  sapFloor: number | null;
  sapVolume: number | null;
  device: string;
  deviceSerial: string;
  deviceCalibration: string;
  checkTolerance: number;
  notes: string;
};

export type AiReading = {
  file: string;
  date: string;
  sheets: { pageNo: number; title: string }[];
  assumptions: string[];
  questions: string[];
  excluded: string[];
  problems: string[];
};

export type Job = {
  version: 1;
  details: JobDetails;
  model: Model;
  /** site measurements keyed by check-point id (mm) */
  measured: Record<string, number | null>;
  /** set when the wings came from the drawing reader */
  aiReading?: AiReading;
};

const today = () => new Date().toISOString().slice(0, 10);

export function emptyDetails(): JobDetails {
  return {
    site: "",
    plot: "",
    address: "",
    client: "",
    drawings: "",
    preparedBy: "",
    date: today(),
    source: "drawings",
    sourceNote: "",
    sapEnvelope: null,
    sapFloor: null,
    sapVolume: null,
    device: "",
    deviceSerial: "",
    deviceCalibration: "",
    checkTolerance: 2,
    notes: "",
  };
}

export const newId = () => Math.random().toString(36).slice(2, 9);

export function newWing(n: number): Wing {
  return {
    id: newId(),
    name: `Wing ${n}`,
    x: 0,
    y: 0,
    length: 8000,
    width: 5000,
    ridgeAlong: "x",
    sideA: { eaves: 4900, pitch: null },
    sideB: { eaves: 4900, pitch: null },
    ceiling: 4900,
  };
}

export function newBox(kind: Box["kind"], n: number): Box {
  return {
    id: newId(),
    name:
      kind === "add"
        ? `Dormer / bay ${n}`
        : kind === "void"
          ? `Void ${n}`
          : `Recess / cut-out ${n}`,
    kind,
    x0: 0,
    x1: 1500,
    y0: 0,
    y1: 1500,
    z0: 0,
    z1: 2400,
  };
}

export function blankJob(): Job {
  return {
    version: 1,
    details: emptyDetails(),
    model: {
      storeys: [
        { name: "Ground floor", level: 0, ceilingHeight: 2400 },
        { name: "First floor", level: 2650, ceilingHeight: 2400 },
      ],
      wings: [newWing(1)],
      boxes: [],
    },
    measured: {},
  };
}

export function exampleJob(): Job {
  return {
    version: 1,
    details: {
      ...emptyDetails(),
      site: "The White House, Luston",
      plot: "Plot 4",
      address: "Luston, Herefordshire HR6 0EB",
      client: "Mr & Mrs Howells",
      drawings: "Border Oak 6181 BR0-BR9 (BR pack 08.12.25)",
      preparedBy: "Huramic Ltd",
      sourceNote:
        "Calculated from dimensioned drawings: BR1 setting-out less 177.5 mm linings; heights and pitch from sections A-A to E-E.",
      sapEnvelope: 546.63,
      sapFloor: 120.1,
    },
    model: structuredClone(plot4),
    measured: {},
  };
}

const KEY = "envelope-calculator-job-v1";

export function loadSaved(): Job | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const j = JSON.parse(raw);
    return j?.version === 1 ? (j as Job) : null;
  } catch {
    return null;
  }
}

export function save(job: Job) {
  try {
    localStorage.setItem(KEY, JSON.stringify(job));
  } catch {
    /* storage full or blocked */
  }
}

export function downloadJob(job: Job) {
  const name =
    [job.details.site, job.details.plot]
      .filter(Boolean)
      .join(" ")
      .replace(/[^\w\- ]+/g, "")
      .trim() || "envelope-job";
  const blob = new Blob([JSON.stringify(job, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${name}.envelope.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export async function readJobFile(file: File): Promise<Job> {
  let j;
  try {
    j = JSON.parse(await file.text());
  } catch {
    throw new Error("That file isn't a job saved from this app (.envelope.json)");
  }
  if (j?.version !== 1 || !j.model) throw new Error("This file is not an envelope calculator job");
  return { ...j, details: { ...emptyDetails(), ...j.details }, measured: j.measured ?? {} };
}
