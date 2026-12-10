/**
 * Browser-side reading of a drawing pack PDF: page list, sheet type guess, drawing scale,
 * text with real-world coordinates, and page images (an overview plus close-up tiles) to send
 * to the AI. Runs only in the browser (pdf.js).
 */
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";

export type SheetKind =
  | "blockwork"
  | "foundations"
  | "ground-floor"
  | "first-floor"
  | "second-floor"
  | "roof"
  | "sections"
  | "elevations"
  | "notes"
  | "details"
  | "other";

export type PageInfo = {
  pageNo: number;
  title: string;
  drawingNumber: string;
  kind: SheetKind;
  /** drawing scale, e.g. 50 for 1:50, or null when not found */
  scale: number | null;
  /** real-world millimetres per PDF point, or null when the scale could not be worked out */
  realMmPerPt: number | null;
  widthPt: number;
  heightPt: number;
  thumbnail: string;
  /** sent to the AI by default */
  recommended: boolean;
};

export type PreparedSheet = {
  pageNo: number;
  title: string;
  kind: SheetKind;
  scaleNote: string;
  text: string;
  images: string[];
};

const PAPER: Record<string, [number, number]> = {
  A0: [1189, 841],
  A1: [841, 594],
  A2: [594, 420],
  A3: [420, 297],
  A4: [297, 210],
};

let pdfjsPromise: Promise<typeof import("pdfjs-dist")> | null = null;
async function pdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = (async () => {
      const lib = await import("pdfjs-dist");
      const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
      lib.GlobalWorkerOptions.workerSrc = worker.default;
      return lib;
    })();
  }
  return pdfjsPromise;
}

export async function openPdf(file: File): Promise<PDFDocumentProxy> {
  const lib = await pdfjs();
  return lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
}

type TextItem = { str: string; transform: number[] };

async function pageText(page: PDFPageProxy): Promise<TextItem[]> {
  const tc = await page.getTextContent();
  return tc.items.filter(
    (i): i is TextItem & typeof i => "str" in i && typeof i.str === "string" && i.str.trim() !== "",
  ) as TextItem[];
}

const KIND_RULES: [RegExp, SheetKind][] = [
  [/site plan|location plan|block plan/i, "other"],
  [/\bsections?\b/i, "sections"],
  // the base layout carries the setting-out dimensions when there is no separate "base above b & b" sheet
  [/base above|blockwork|setting.?out|base layout/i, "blockwork"],
  [/trench|foundation/i, "foundations"],
  [/ground floor/i, "ground-floor"],
  [/first floor/i, "first-floor"],
  [/second floor|attic|loft (plan|layout)/i, "second-floor"],
  [/roof (plan|layout)/i, "roof"],
  [/elevation/i, "elevations"],
  [/construction notes|specification/i, "notes"],
  [/detail|chimney/i, "details"],
];

/** Guess the sheet title and type from its text. Border Oak sheets carry "Drawing Name" in the title block. */
export function classify(texts: string[]): {
  title: string;
  drawingNumber: string;
  kind: SheetKind;
} {
  const joined = texts.join(" \n");
  let title = "";
  const idx = texts.findIndex((t) => /^drawing name$/i.test(t.trim()));
  if (idx >= 0)
    title =
      texts
        .slice(idx + 1)
        .find((t) => t.trim().length > 2 && !/^scale|^date|^drawn/i.test(t.trim()))
        ?.trim() ?? "";
  if (!title) {
    const big = texts.find(
      (t) => /(plan|layout|section|elevation|notes)/i.test(t) && t.length < 60,
    );
    title = big?.trim() ?? "";
  }
  const drawingNumber =
    joined
      .match(/\b\d{3,5}\s*[•·.-]\s*[A-Z]{1,4}\s*[•·.-]\s*[A-Z0-9]{1,5}\b/)?.[0]
      ?.replace(/\s+/g, "") ?? "";
  const subject = `${title} ${joined.slice(0, 4000)}`;
  const kind =
    KIND_RULES.find(([re]) => re.test(title))?.[1] ??
    KIND_RULES.find(([re]) => re.test(subject))?.[1] ??
    "other";
  return { title: title || "Untitled sheet", drawingNumber, kind };
}

/** "Scale: 1:50 @ A1" -> scale 50 and real mm per PDF point for this page size. */
export function scaleFromText(
  text: string,
  widthPt: number,
  heightPt: number,
): { scale: number | null; realMmPerPt: number | null } {
  const m = text.match(/1\s*:\s*(\d{1,4})\s*(?:@\s*(A[0-4]))?/i);
  if (!m) return { scale: null, realMmPerPt: null };
  const scale = Number(m[1]);
  const longPt = Math.max(widthPt, heightPt);
  const paper = m[2] ? PAPER[m[2].toUpperCase()] : undefined;
  // mm of paper per point: from the stated sheet size if given, otherwise assume printed at true size
  const paperMmPerPt = paper ? paper[0] / longPt : 25.4 / 72;
  return { scale, realMmPerPt: paperMmPerPt * scale };
}

const RECOMMENDED: SheetKind[] = [
  "blockwork",
  "ground-floor",
  "first-floor",
  "second-floor",
  "sections",
  "notes",
];

export async function listPages(doc: PDFDocumentProxy): Promise<PageInfo[]> {
  const out: PageInfo[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const vp = page.getViewport({ scale: 1 });
    const items = await pageText(page);
    const strs = items.map((i) => i.str);
    const { title, drawingNumber, kind } = classify(strs);
    const { scale, realMmPerPt } = scaleFromText(strs.join(" "), vp.width, vp.height);
    out.push({
      pageNo: n,
      title,
      drawingNumber,
      kind,
      scale,
      realMmPerPt,
      widthPt: vp.width,
      heightPt: vp.height,
      thumbnail: await render(page, 360, 0.7),
      recommended: RECOMMENDED.includes(kind),
    });
  }
  // where a pack has both a "base above b & b" sheet and a base layout, the first one is enough
  if (out.some((p) => /base above/i.test(p.title)))
    for (const p of out) if (/base layout/i.test(p.title)) p.recommended = false;
  return out;
}

async function render(
  page: PDFPageProxy,
  longEdgePx: number,
  quality: number,
  crop?: { x: number; y: number; w: number; h: number },
): Promise<string> {
  const base = page.getViewport({ scale: 1 });
  const region = crop ?? { x: 0, y: 0, w: base.width, h: base.height };
  const s = longEdgePx / Math.max(region.w, region.h);
  const vp = page.getViewport({ scale: s, offsetX: -region.x * s, offsetY: -region.y * s });
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(region.w * s);
  canvas.height = Math.round(region.h * s);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, canvas, viewport: vp }).promise;
  const url = canvas.toDataURL("image/jpeg", quality);
  canvas.width = canvas.height = 0;
  return url;
}

/**
 * Everything the AI needs for one sheet: an overview image, close-up tiles (3 x 2 with overlap,
 * so dimension text is legible), and the sheet's text with positions in real-world mm.
 */
export async function prepareSheet(doc: PDFDocumentProxy, info: PageInfo): Promise<PreparedSheet> {
  const page = await doc.getPage(info.pageNo);
  const vp = page.getViewport({ scale: 1 });
  const images = [await render(page, 1568, 0.72)];
  const notesOnly = info.kind === "notes";
  if (!notesOnly) {
    const cols = vp.width >= vp.height ? 3 : 2,
      rows = vp.width >= vp.height ? 2 : 3;
    const tw = vp.width / cols,
      th = vp.height / rows,
      ov = 0.08;
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const x = Math.max(0, c * tw - tw * ov),
          y = Math.max(0, r * th - th * ov);
        const w = Math.min(vp.width - x, tw * (1 + 2 * ov)),
          h = Math.min(vp.height - y, th * (1 + 2 * ov));
        images.push(await render(page, 1568, 0.72, { x, y, w, h }));
      }
  }
  const items = await pageText(page);
  const k = info.realMmPerPt;
  const lines = items.map((it) => {
    const [px, py] = vp.convertToViewportPoint(it.transform[4] ?? 0, it.transform[5] ?? 0);
    const angle = Math.round(
      (Math.atan2(it.transform[1] ?? 0, it.transform[0] ?? 1) * 180) / Math.PI,
    );
    const pos = k
      ? `${Math.round(px * k)},${Math.round(py * k)}`
      : `${Math.round(px)},${Math.round(py)}pt`;
    return `${pos}${angle ? ` r${angle}` : ""}: ${it.str.trim()}`;
  });
  const scaleNote = info.scale
    ? `Scale 1:${info.scale}. Text positions are x,y in real-world mm from the sheet's top-left corner (y downwards); "r90" marks rotated text. Tile images run left to right, then top to bottom, overlapping by about 8%.`
    : "Scale not found on this sheet. Text positions are in PDF points from the top-left.";
  return {
    pageNo: info.pageNo,
    title: info.title,
    kind: info.kind,
    scaleNote,
    text: lines.slice(0, 3000).join("\n"),
    images,
  };
}
