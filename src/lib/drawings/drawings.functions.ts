import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { callModel } from "@/server/ai";
import { ASSEMBLER, SHEET_READER, assemblerUserText, sheetUserText } from "@/lib/drawings/prompts";
import { parseJsonReply } from "@/lib/drawings/schema";

const SheetInput = z.object({
  pageNo: z.number(),
  title: z.string(),
  kind: z.string(),
  scaleNote: z.string(),
  text: z.string().max(400_000),
  images: z.array(z.string().startsWith("data:image/")).max(12),
});

/** Step 1: read the facts on one sheet. */
export const readSheet = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => SheetInput.parse(d))
  .handler(async ({ data }) => {
    const reply = await callModel({
      system: SHEET_READER,
      text: sheetUserText(data),
      images: data.images,
      maxTokens: 16000,
    });
    return {
      pageNo: data.pageNo,
      title: data.title,
      factsJson: JSON.stringify(parseJsonReply(reply)),
    };
  });

const AssembleInput = z.object({
  hint: z.string().max(2000).default(""),
  sheets: z
    .array(z.object({ pageNo: z.number(), title: z.string(), facts: z.unknown() }))
    .min(1)
    .max(40),
});

/** Step 2: turn every sheet's facts into wings, storeys and boxes. Returns the raw JSON; the browser checks it. */
export const assembleModel = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => AssembleInput.parse(d))
  .handler(async ({ data }) => {
    const reply = await callModel({
      system: ASSEMBLER,
      text: assemblerUserText(data.sheets, data.hint),
      maxTokens: 20000,
    });
    return { json: JSON.stringify(parseJsonReply(reply)) };
  });
