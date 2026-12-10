import { GatewayError, streamMessage } from "@lovable.dev/ai-gateway";

// The Messages surface has no bundled model types (they come from `ai-gateway generate`, which needs the
// project's API key). These narrow types cover exactly what this file sends and reads.
type MessagesContentBlock =
  | { type: "text"; text: string }
  | {
      type: "image";
      source: {
        type: "base64";
        media_type: "image/jpeg" | "image/png" | "image/gif" | "image/webp";
        data: string;
      };
    };
type MessagesStreamEvent = { type: string; delta?: { type?: string; text?: string } };
type MessagesPayload = {
  model: string;
  system: string;
  messages: { role: "user"; content: MessagesContentBlock[] }[];
  max_tokens: number;
};
const streamClaude = streamMessage as unknown as (
  payload: MessagesPayload,
) => Promise<AsyncIterable<MessagesStreamEvent>>;

/** The one place the app talks to an AI model. Server-only. */
export type ModelInput = {
  system: string;
  text: string;
  images?: string[];
  maxTokens?: number;
};

export const AI_NOT_CONNECTED = "AI_NOT_CONNECTED";

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"] as const;
type ImageType = (typeof IMAGE_TYPES)[number];
const isImageType = (t: string | undefined): t is ImageType => IMAGE_TYPES.includes(t as ImageType);

function imageBlock(dataUrl: string): MessagesContentBlock {
  const match = /^data:([^;,]+);base64,(.*)$/s.exec(dataUrl);
  const mediaType = match?.[1];
  const data = match?.[2];
  if (!data || !isImageType(mediaType)) {
    throw new Error("Each image must be a base64 JPEG, PNG, GIF or WebP data URL.");
  }

  return {
    type: "image",
    source: {
      type: "base64",
      media_type: mediaType,
      data,
    },
  };
}

function readableError(error: unknown): Error {
  if (error instanceof GatewayError) {
    if (error.httpStatus === 402 || error.code === "payment_required") {
      return new Error("402: AI credits have run out.");
    }
    if (error.httpStatus === 429 || error.code === "rate_limited") {
      return new Error("429: Too many AI requests; please try again shortly.");
    }
    const status = error.httpStatus ? ` (${error.httpStatus})` : "";
    return new Error(`AI request failed${status}: ${error.message}`);
  }
  const message = error instanceof Error ? error.message : "Unknown error";
  return new Error(`AI request failed: ${message}`);
}

export async function callModel(input: ModelInput): Promise<string> {
  try {
    const content = [
      { type: "text" as const, text: input.text },
      ...(input.images ?? []).map(imageBlock),
    ];
    const stream = await streamClaude({
      model: "anthropic/claude-sonnet-5-5",
      system: input.system,
      messages: [{ role: "user", content }],
      max_tokens: input.maxTokens ?? 8000,
      // This model's request contract only supports its default temperature.
    });

    let reply = "";
    for await (const event of stream) {
      if (event.type === "content_block_delta" && event.delta?.type === "text_delta") {
        reply += event.delta.text ?? "";
      }
    }
    return reply;
  } catch (error) {
    throw readableError(error);
  }
}
